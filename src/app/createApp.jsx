/** @jsxRuntime automatic */
/** @jsxImportSource hono/jsx */
import yaml from 'js-yaml';
import { Hono } from 'hono';
import { Layout } from '../components/Layout.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { Form } from '../components/Form.jsx';
import { Footer } from '../components/Footer.jsx';
import { SingboxConfigBuilder } from '../builders/SingboxConfigBuilder.js';
import { ClashConfigBuilder } from '../builders/ClashConfigBuilder.js';
import { SurgeConfigBuilder } from '../builders/SurgeConfigBuilder.js';
import { createTranslator, resolveLanguage } from '../i18n/index.js';
import { encodeBase64, tryDecodeSubscriptionLines } from '../utils.js';
import { APP_NAME, APP_SUBTITLE } from '../constants.js';
import { ShortLinkService } from '../services/shortLinkService.js';
import { ConfigStorageService } from '../services/configStorageService.js';
import { ServiceError, MissingDependencyError, InvalidPayloadError } from '../services/errors.js';
import { parseProxyServerNameserverPolicy } from '../config/proxyServerDnsPolicy.js';
import { normalizeRuntime } from '../runtime/runtimeConfig.js';
import { PREDEFINED_RULE_SETS, SING_BOX_CONFIG, SING_BOX_CONFIG_V1_11, generateSubconverterConfig } from '../config/index.js';
import { readResponseText } from '../parsers/subscription/httpSubscriptionFetcher.js';

const DEFAULT_USER_AGENT = 'curl/7.74.0';
const SIMULATED_CLIENT_USER_AGENTS = {
    xray: 'v2rayN/6.45',
    singbox: 'sing-box 1.12.0',
    clash: 'Clash.Meta/1.18.0',
    surge: 'Surge/3189'
};
const CLIENT_USER_AGENT_PATTERNS = {
    xray: [/xray/i, /v2ray/i, /v2rayn/i, /v2rayng/i, /nekobox/i, /hiddify/i],
    singbox: [/sing-box/i, /singbox/i, /sfa/i, /nekobox/i, /hiddify/i],
    clash: [/clash/i, /mihomo/i, /metacubex/i, /clashx/i, /clashforwindows/i, /clash for windows/i, /clashforandroid/i, /clash for android/i, /cfw/i, /openclash/i, /stash/i, /verge/i],
    surge: [/surge/i]
};

export function createApp(bindings = {}) {
    const runtime = normalizeRuntime(bindings);
    const services = {
        shortLinks: runtime.kv ? new ShortLinkService(runtime.kv, { shortLinkTtlSeconds: runtime.config.shortLinkTtlSeconds }) : null,
        configStorage: runtime.kv ? new ConfigStorageService(runtime.kv, { configTtlSeconds: runtime.config.configTtlSeconds }) : null
    };

    const app = new Hono();

    app.use('*', async (c, next) => {
        const acceptLanguage = getRequestHeader(c.req, 'Accept-Language');
        const lang = c.req.query('lang') || acceptLanguage?.split(',')[0] || 'zh-CN';
        c.set('lang', lang);
        c.set('t', createTranslator(lang));
        await next();
    });

    app.get('/', (c) => {
        const t = c.get('t');
        const lang = resolveLanguage(c.get('lang'));
        const subtitle = APP_SUBTITLE[lang] || APP_SUBTITLE['zh-CN'];

        return c.html(
            <Layout title={t('pageTitle')} description={t('pageDescription')} keywords={t('pageKeywords')}>
                <div class="flex flex-col min-h-screen">
                    <Navbar />
                    <main class="flex-1">
                        <div class="container mx-auto px-4 py-8 pt-24">
                            <div class="max-w-4xl mx-auto">
                                <div class="text-center mb-12 pt-8">
                                    <h1 class="text-4xl md:text-5xl font-bold text-gray-900 dark:text-white mb-4 tracking-tight">
                                        {APP_NAME}
                                    </h1>
                                    <p class="text-lg text-gray-600 dark:text-gray-400 max-w-2xl mx-auto">
                                        {subtitle}
                                    </p>
                                </div>
                                <Form t={t} lang={lang} />
                            </div>
                        </div>
                    </main>
                    <Footer />
                </div>
            </Layout>
        );
    });

    app.get('/singbox', async (c) => {
        try {
            const config = c.req.query('config');
            if (!config) {
                return c.text('Missing config parameter', 400);
            }

            const selectedRules = parseSelectedRules(c.req.query('selectedRules'));
            const customRules = parseJsonArray(c.req.query('customRules'));
            const clientType = resolveClientType(c.req, 'singbox');
            const ua = resolveEffectiveUserAgent(c.req, c.req.query('ua'), clientType);
            const groupByCountry = parseBooleanFlag(c.req.query('group_by_country'));
            const includeAutoSelect = c.req.query('include_auto_select') !== 'false';
            const useProviders = parseBooleanFlag(c.req.query('use_providers'));
            const enableClashUI = parseBooleanFlag(c.req.query('enable_clash_ui'));
            const externalController = c.req.query('external_controller');
            const externalUiDownloadUrl = c.req.query('external_ui_download_url');
            const configId = c.req.query('configId');
            const lang = c.get('lang');

            const requestedSingboxVersion = c.req.query('singbox_version') || c.req.query('sb_version') || c.req.query('sb_ver');
            const singboxConfigVersion = resolveSingboxConfigVersion(requestedSingboxVersion, ua);

            let baseConfig = singboxConfigVersion === '1.11' ? SING_BOX_CONFIG_V1_11 : SING_BOX_CONFIG;
            if (configId) {
                const storage = requireConfigStorage(services.configStorage);
                const storedConfig = await storage.getConfigById(configId);
                if (storedConfig) {
                    baseConfig = storedConfig;
                }
            }

            const builder = new SingboxConfigBuilder(
                config,
                selectedRules,
                customRules,
                baseConfig,
                lang,
                ua,
                groupByCountry,
                enableClashUI,
                externalController,
                externalUiDownloadUrl,
                singboxConfigVersion,
                includeAutoSelect,
                useProviders
            );
            await builder.build();
            const result = c.json(builder.config);
            if (builder.subscriptionInfo) {
                result.headers.set('subscription-userinfo', formatSubscriptionInfo(builder.subscriptionInfo));
            }
            return result;
        } catch (error) {
            return handleError(c, error, runtime.logger);
        }
    });

    app.get('/clash', async (c) => {
        try {
            const config = c.req.query('config');
            if (!config) {
                return c.text('Missing config parameter', 400);
            }

            const selectedRules = parseSelectedRules(c.req.query('selectedRules'));
            const customRules = parseJsonArray(c.req.query('customRules'));
            let proxyServerNameserverPolicy;
            try { proxyServerNameserverPolicy = parseProxyServerNameserverPolicy(c.req.query('proxy_server_nameserver_policy'), yaml.load); }
            catch (error) { throw new InvalidPayloadError('Invalid proxy-server-nameserver-policy: ' + error.message); }
            const ua = resolveEffectiveUserAgent(c.req, c.req.query('ua'), resolveClientType(c.req, 'clash'));
            const groupByCountry = parseBooleanFlag(c.req.query('group_by_country'));
            const includeAutoSelect = c.req.query('include_auto_select') !== 'false';
            const useProviders = parseBooleanFlag(c.req.query('use_providers'));
            const enableClashUI = parseBooleanFlag(c.req.query('enable_clash_ui'));
            const externalController = c.req.query('external_controller');
            const externalUiDownloadUrl = c.req.query('external_ui_download_url');
            const configId = c.req.query('configId');
            const lang = c.get('lang');

            let baseConfig;
            if (configId) {
                const storage = requireConfigStorage(services.configStorage);
                baseConfig = await storage.getConfigById(configId);
            }

            const builder = new ClashConfigBuilder(
                config,
                selectedRules,
                customRules,
                baseConfig,
                lang,
                ua,
                groupByCountry,
                enableClashUI,
                externalController,
                externalUiDownloadUrl,
                includeAutoSelect,
                useProviders,
                proxyServerNameserverPolicy
            );
            await builder.build();
            const clashHeaders = { 'Content-Type': 'text/yaml; charset=utf-8' };
            if (builder.subscriptionInfo) {
                clashHeaders['subscription-userinfo'] = formatSubscriptionInfo(builder.subscriptionInfo);
            }
            return c.text(builder.formatConfig(), 200, clashHeaders);
        } catch (error) {
            return handleError(c, error, runtime.logger);
        }
    });

    app.get('/surge', async (c) => {
        try {
            const config = c.req.query('config');
            if (!config) {
                return c.text('Missing config parameter', 400);
            }

            const selectedRules = parseSelectedRules(c.req.query('selectedRules'));
            const customRules = parseJsonArray(c.req.query('customRules'));
            const ua = resolveEffectiveUserAgent(c.req, c.req.query('ua'), resolveClientType(c.req, 'surge'));
            const groupByCountry = parseBooleanFlag(c.req.query('group_by_country'));
            const includeAutoSelect = c.req.query('include_auto_select') !== 'false';
            const configId = c.req.query('configId');
            const lang = c.get('lang');

            let baseConfig;
            if (configId) {
                const storage = requireConfigStorage(services.configStorage);
                baseConfig = await storage.getConfigById(configId);
            }

            const builder = new SurgeConfigBuilder(
                config,
                selectedRules,
                customRules,
                baseConfig,
                lang,
                ua,
                groupByCountry,
                includeAutoSelect
            );
            builder.setSubscriptionUrl(c.req.url);
            await builder.build();
            const surgeHeaders = {};
            if (builder.subscriptionInfo) {
                surgeHeaders['subscription-userinfo'] = formatSubscriptionInfo(builder.subscriptionInfo);
            }
            return c.text(builder.formatConfig(), 200, surgeHeaders);
        } catch (error) {
            return handleError(c, error, runtime.logger);
        }
    });

    app.get('/subconverter', (c) => {
        try {
            const rawSelectedRules = c.req.query('selectedRules');
            let selectedRules;

            if (!rawSelectedRules) {
                selectedRules = PREDEFINED_RULE_SETS.balanced;
            } else if (PREDEFINED_RULE_SETS[rawSelectedRules]) {
                selectedRules = PREDEFINED_RULE_SETS[rawSelectedRules];
            } else {
                try {
                    const parsed = JSON.parse(rawSelectedRules);
                    if (Array.isArray(parsed)) {
                        selectedRules = parsed;
                    } else {
                        return c.text('Invalid selectedRules: must be a preset name (minimal, balanced, comprehensive) or a JSON array', 400);
                    }
                } catch {
                    return c.text(`Invalid selectedRules: "${rawSelectedRules}" is not a valid preset name or JSON array. Valid presets: minimal, balanced, comprehensive`, 400);
                }
            }

            const includeAutoSelect = c.req.query('include_auto_select') !== 'false';
            const groupByCountry = parseBooleanFlag(c.req.query('group_by_country'));
            const lang = c.get('lang');

            const config = generateSubconverterConfig({
                selectedRules,
                lang,
                includeAutoSelect,
                groupByCountry
            });

            return c.text(config, 200, {
                'Content-Type': 'text/plain; charset=utf-8'
            });
        } catch (error) {
            return handleError(c, error, runtime.logger);
        }
    });

    app.get('/raw', async (c) => {
        try {
            const url = c.req.query('url');
            let config = c.req.query('config');
            let clientType = resolveClientType(c.req);
            let userAgent = resolveEffectiveUserAgent(c.req, c.req.query('ua'), clientType);

            if (url) {
                let parsedUrl;
                try {
                    parsedUrl = new URL(url);
                } catch {
                    return c.text('Invalid URL parameter', 400);
                }

                const shortMatch = parsedUrl.pathname.match(/^\/([bcxs])\/([a-zA-Z0-9_-]+)$/);
                if (shortMatch) {
                    const shortLinks = requireShortLinkService(services.shortLinks);
                    const originalParam = await shortLinks.resolveShortCode(shortMatch[2]);
                    if (!originalParam) return c.text('Short URL not found', 404);

                    const mapping = { b: 'singbox', c: 'clash', x: 'xray', s: 'surge' };
                    parsedUrl = new URL(`${parsedUrl.origin}/${mapping[shortMatch[1]]}${originalParam}`);
                }

                const params = new URLSearchParams(parsedUrl.search);
                config = params.get('config') || '';
                clientType = normalizeClientType(params.get('client')) || inferClientTypeFromPathname(parsedUrl.pathname) || clientType;
                userAgent = resolveRawRequestUserAgent(c.req, params, clientType);
            }

            if (!config) {
                return c.text('Missing config parameter', 400);
            }

            const proxylist = config.split('\n');
            const finalProxyList = [];
            const headers = { 'User-Agent': userAgent };

            for (const proxy of proxylist) {
                const trimmedProxy = proxy.trim();
                if (!trimmedProxy) continue;

                if (trimmedProxy.startsWith('http://') || trimmedProxy.startsWith('https://')) {
                    try {
                        const response = await fetch(trimmedProxy, { method: 'GET', headers });
                        const text = await readResponseText(response);
                        let processed = tryDecodeSubscriptionLines(text, { decodeUriComponent: true });
                        if (!Array.isArray(processed)) processed = [processed];
                        finalProxyList.push(...processed.filter(item => typeof item === 'string' && item.trim() !== ''));
                    } catch (e) {
                        runtime.logger.warn('Failed to fetch the proxy', e);
                    }
                } else {
                    let processed = tryDecodeSubscriptionLines(trimmedProxy);
                    if (!Array.isArray(processed)) processed = [processed];
                    finalProxyList.push(...processed.filter(item => typeof item === 'string' && item.trim() !== ''));
                }
            }

            const finalString = finalProxyList.join('\n').trim();
            if (!finalString) {
                return c.text('Missing config parameter', 400);
            }

            return c.text(finalString, 200, {
                'Content-Type': 'text/plain; charset=utf-8'
            });
        } catch (error) {
            return handleError(c, error, runtime.logger);
        }
    });

    app.get('/xray', async (c) => {
        const inputString = c.req.query('config');
        if (!inputString) {
            return c.text('Missing config parameter', 400);
        }

        const proxylist = inputString.split('\n');
        const finalProxyList = [];
        const userAgent = resolveEffectiveUserAgent(c.req, c.req.query('ua'), resolveClientType(c.req, 'xray'));
        const headers = { 'User-Agent': userAgent };

        for (const proxy of proxylist) {
            const trimmedProxy = proxy.trim();
            if (!trimmedProxy) continue;

            if (trimmedProxy.startsWith('http://') || trimmedProxy.startsWith('https://')) {
                try {
                    const response = await fetch(trimmedProxy, { method: 'GET', headers });
                    const text = await readResponseText(response);
                    let processed = tryDecodeSubscriptionLines(text, { decodeUriComponent: true });
                    if (!Array.isArray(processed)) processed = [processed];
                    finalProxyList.push(...processed.filter(item => typeof item === 'string' && item.trim() !== ''));
                } catch (e) {
                    runtime.logger.warn('Failed to fetch the proxy', e);
                }
            } else {
                let processed = tryDecodeSubscriptionLines(trimmedProxy);
                if (!Array.isArray(processed)) processed = [processed];
                finalProxyList.push(...processed.filter(item => typeof item === 'string' && item.trim() !== ''));
            }
        }

        const finalString = finalProxyList.join('\n');
        if (!finalString) {
            return c.text('Missing config parameter', 400);
        }

        return c.text(encodeBase64(finalString));
    });

    app.get('/shorten-v2', async (c) => {
        try {
            const url = c.req.query('url');
            if (!url) {
                return c.text('Missing URL parameter', 400);
            }
            let parsedUrl;
            try {
                parsedUrl = new URL(url);
            } catch {
                return c.text('Invalid URL parameter', 400);
            }
            const queryString = parsedUrl.search;

            const shortLinks = requireShortLinkService(services.shortLinks);
            const code = await shortLinks.createShortLink(queryString, c.req.query('shortCode'));
            return c.text(code);
        } catch (error) {
            return handleError(c, error, runtime.logger);
        }
    });

    const redirectHandler = (prefix) => async (c) => {
        try {
            const code = c.req.param('code');
            const shortLinks = requireShortLinkService(services.shortLinks);
            const originalParam = await shortLinks.resolveShortCode(code);
            if (!originalParam) return c.text('Short URL not found', 404);

            const url = new URL(c.req.url);
            return c.redirect(`${url.origin}/${prefix}${originalParam}`);
        } catch (error) {
            return handleError(c, error, runtime.logger);
        }
    };

    app.get('/s/:code', redirectHandler('surge'));
    app.get('/b/:code', redirectHandler('singbox'));
    app.get('/c/:code', redirectHandler('clash'));
    app.get('/x/:code', redirectHandler('xray'));

    app.post('/config', async (c) => {
        try {
            const { type, content } = await c.req.json();
            const storage = requireConfigStorage(services.configStorage);
            const configId = await storage.saveConfig(type, content);
            return c.text(configId);
        } catch (error) {
            if (error instanceof SyntaxError) {
                return c.text(`Invalid format: ${error.message}`, 400);
            }
            return handleError(c, error, runtime.logger);
        }
    });

    app.get('/config', async (c) => {
        try {
            const configId = c.req.query('id') || c.req.query('configId');
            if (!configId) {
                return c.text('Missing config parameter', 400);
            }

            const storage = requireConfigStorage(services.configStorage);
            const storedConfig = await storage.getConfigById(configId);
            if (!storedConfig) {
                return c.text('Not Found', 404);
            }

            const type = inferConfigTypeFromId(configId);
            return c.json({
                id: configId,
                type,
                content: stringifyStoredConfig(type, storedConfig)
            });
        } catch (error) {
            return handleError(c, error, runtime.logger);
        }
    });

    app.get('/resolve', async (c) => {
        try {
            const shortUrl = c.req.query('url');
            const t = c.get('t');
            if (!shortUrl) return c.text(t('missingUrl'), 400);

            let urlObj;
            try {
                urlObj = new URL(shortUrl);
            } catch {
                return c.text(t('invalidShortUrl'), 400);
            }
            const pathParts = urlObj.pathname.split('/');
            if (pathParts.length < 3) return c.text(t('invalidShortUrl'), 400);

            const prefix = pathParts[1];
            const shortCode = pathParts[2];
            if (!['b', 'c', 'x', 's'].includes(prefix)) return c.text(t('invalidShortUrl'), 400);

            const shortLinks = requireShortLinkService(services.shortLinks);
            const originalParam = await shortLinks.resolveShortCode(shortCode);
            if (!originalParam) return c.text(t('shortUrlNotFound'), 404);

            const mapping = { b: 'singbox', c: 'clash', x: 'xray', s: 'surge' };
            const originalUrl = `${urlObj.origin}/${mapping[prefix]}${originalParam}`;
            return c.json({ originalUrl });
        } catch (error) {
            return handleError(c, error, runtime.logger);
        }
    });

    app.get('/favicon.ico', async (c) => {
        if (!runtime.assetFetcher) {
            return c.notFound();
        }
        try {
            return await runtime.assetFetcher(c.req.raw);
        } catch (error) {
            runtime.logger.warn('Asset fetch failed', error);
            return c.notFound();
        }
    });

    return app;
}

export function parseSelectedRules(raw) {
    if (!raw) return [];

    // 首先检查是否是预设名称 (minimal, balanced, comprehensive)
    // 这确保向后兼容主分支的 API 行为
    if (typeof raw === 'string' && PREDEFINED_RULE_SETS[raw]) {
        return PREDEFINED_RULE_SETS[raw];
    }

    // 尝试解析为 JSON 数组
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        // 解析失败，回退到 minimal 预设
        console.warn(`Failed to parse selectedRules: ${raw}, falling back to minimal`);
        return PREDEFINED_RULE_SETS.minimal;
    }
}

function parseJsonArray(raw) {
    if (!raw) return [];
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function parseBooleanFlag(value) {
    return value === 'true' || value === true;
}

function formatSubscriptionInfo(info) {
    if (!info || typeof info !== 'object') return '';
    const parts = [];
    if (typeof info.upload === 'number') parts.push(`upload=${info.upload}`);
    if (typeof info.download === 'number') parts.push(`download=${info.download}`);
    if (typeof info.total === 'number') parts.push(`total=${info.total}`);
    if (typeof info.expire === 'number') parts.push(`expire=${info.expire}`);
    return parts.join('; ');
}

function normalizeClientType(value) {
    if (typeof value !== 'string') {
        return null;
    }

    const normalized = value.trim().toLowerCase();
    if (!normalized) {
        return null;
    }

    if (normalized === 'sing-box') return 'singbox';
    if (normalized === 'clash-meta' || normalized === 'clash_meta' || normalized === 'mihomo') return 'clash';
    if (normalized === 'v2ray' || normalized === 'v2rayn') return 'xray';

    return Object.hasOwn(SIMULATED_CLIENT_USER_AGENTS, normalized) ? normalized : null;
}

function inferClientTypeFromPathname(pathname) {
    if (typeof pathname !== 'string') {
        return null;
    }

    const match = pathname.match(/^\/(singbox|clash|xray|surge)(?:\/|$)/i);
    return match ? normalizeClientType(match[1]) : null;
}

function resolveClientType(request, fallbackClientType = null) {
    const explicitClient = normalizeClientType(request?.query?.('client'));
    if (explicitClient) {
        return explicitClient;
    }

    try {
        const url = new URL(request.url);
        return inferClientTypeFromPathname(url.pathname) || normalizeClientType(fallbackClientType);
    } catch {
        return normalizeClientType(fallbackClientType);
    }
}

function getSimulatedClientUserAgent(clientType) {
    return clientType ? SIMULATED_CLIENT_USER_AGENTS[clientType] || null : null;
}

function isRecognizedClientUserAgent(userAgent, clientType) {
    if (typeof userAgent !== 'string' || !userAgent || !clientType) {
        return false;
    }

    const patterns = CLIENT_USER_AGENT_PATTERNS[clientType] || [];
    return patterns.some(pattern => pattern.test(userAgent));
}

function resolveEffectiveUserAgent(request, explicitUserAgent, clientType = null) {
    const trimmedExplicit = typeof explicitUserAgent === 'string' ? explicitUserAgent.trim() : '';
    if (trimmedExplicit) {
        return trimmedExplicit;
    }

    const requestUserAgent = getRequestHeader(request, 'User-Agent');
    if (isRecognizedClientUserAgent(requestUserAgent, clientType)) {
        return requestUserAgent;
    }

    return getSimulatedClientUserAgent(clientType) || requestUserAgent || DEFAULT_USER_AGENT;
}

function resolveRawRequestUserAgent(request, params, clientType = null) {
    const explicitUserAgent = params?.get?.('ua') || request?.query?.('ua');
    return resolveEffectiveUserAgent(request, explicitUserAgent, clientType);
}

function inferConfigTypeFromId(configId) {
    const prefix = String(configId || '').split('_')[0];
    if (prefix === 'clash' || prefix === 'surge' || prefix === 'singbox') {
        return prefix;
    }
    return 'singbox';
}

function stringifyStoredConfig(type, storedConfig) {
    if (type === 'clash') {
        return yaml.dump(storedConfig, {
            noRefs: true,
            lineWidth: -1
        });
    }

    return JSON.stringify(storedConfig, null, 2);
}

function parseSemverLike(value) {
    if (typeof value !== 'string') {
        return null;
    }
    const trimmed = value.trim();
    if (!trimmed) {
        return null;
    }
    const match = trimmed.match(/(\d+)\.(\d+)(?:\.(\d+))?/);
    if (!match) {
        return null;
    }
    return {
        major: Number(match[1]),
        minor: Number(match[2]),
        patch: match[3] ? Number(match[3]) : 0
    };
}

function isSingboxLegacyConfig(version) {
    if (!version || Number.isNaN(version.major) || Number.isNaN(version.minor)) {
        return false;
    }
    if (version.major !== 1) {
        return version.major < 1;
    }
    return version.minor < 12;
}

function resolveSingboxConfigVersion(requestedVersion, userAgent) {
    const normalizedRequested = typeof requestedVersion === 'string' ? requestedVersion.trim().toLowerCase() : '';
    if (normalizedRequested && normalizedRequested !== 'auto') {
        if (normalizedRequested === 'legacy') return '1.11';
        if (normalizedRequested === 'latest') return '1.12';
        const parsed = parseSemverLike(normalizedRequested);
        if (parsed) {
            return isSingboxLegacyConfig(parsed) ? '1.11' : '1.12';
        }
    }

    if (typeof userAgent === 'string' && userAgent) {
        const uaMatch = userAgent.match(/sing-box\/(\d+\.\d+(?:\.\d+)?)/i) || userAgent.match(/sing-box\s+(\d+\.\d+(?:\.\d+)?)/i);
        const versionString = uaMatch?.[1];
        const parsed = versionString ? parseSemverLike(versionString) : null;
        if (parsed) {
            return isSingboxLegacyConfig(parsed) ? '1.11' : '1.12';
        }
    }

    return '1.12';
}

function getRequestHeader(request, name) {
    if (!request || !name) {
        return undefined;
    }

    try {
        const value = request.header(name);
        if (value !== undefined) {
            return value;
        }
    } catch {
        // Fallback if HonoRequest.header cannot read from the raw request.
    }

    const headers = request.raw?.headers;
    if (!headers) {
        return undefined;
    }

    if (typeof headers.get === 'function') {
        return headers.get(name) ?? headers.get(name.toLowerCase()) ?? undefined;
    }

    if (typeof headers === 'object') {
        const lowerName = name.toLowerCase();
        const headerValue = headers[lowerName] ?? headers[name];
        if (Array.isArray(headerValue)) {
            return headerValue[0];
        }
        return headerValue;
    }

    return undefined;
}

function requireShortLinkService(service) {
    if (!service) {
        throw new MissingDependencyError('Short link functionality is unavailable');
    }
    return service;
}

function requireConfigStorage(service) {
    if (!service) {
        throw new MissingDependencyError('Config storage functionality is unavailable');
    }
    return service;
}

function handleError(c, error, logger) {
    if (error instanceof ServiceError) {
        return c.text(error.message, error.status);
    }
    logger.error?.('Unhandled error', error);
    return c.text(`Error: ${error.message}`, 500);
}
