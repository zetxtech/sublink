import { describe, it, expect } from 'vitest';
import yaml from 'js-yaml';
import { createTranslator } from '../src/i18n/index.js';
import { ClashConfigBuilder } from '../src/builders/ClashConfigBuilder.js';
import { SingboxConfigBuilder } from '../src/builders/SingboxConfigBuilder.js';
import { SurgeConfigBuilder } from '../src/builders/SurgeConfigBuilder.js';
import { generateRules, generateRuleSets, generateSubconverterConfig, PREDEFINED_RULE_SETS } from '../src/config/index.js';

const t = createTranslator('zh-CN');
const group = name => t(`outboundNames.${name}`);
const input = `
proxies:
  - name: US-Node
    type: ss
    server: a.example.com
    port: 443
    cipher: aes-128-gcm
    password: test
`;

describe('US Government and Spotify rules', () => {
    it('stays out of the minimal and balanced presets', () => {
        for (const preset of ['minimal', 'balanced']) {
            expect(PREDEFINED_RULE_SETS[preset]).not.toContain('US Government');
            expect(PREDEFINED_RULE_SETS[preset]).not.toContain('Spotify');
        }
        expect(PREDEFINED_RULE_SETS.comprehensive).toContain('US Government');
        expect(PREDEFINED_RULE_SETS.comprehensive).toContain('Spotify');
    });

    it('generates .gov/.mil suffix rules and the spotify rule set', () => {
        const rules = generateRules(['US Government', 'Spotify']);
        expect(rules.find(rule => rule.outbound === 'US Government').domain_suffix).toEqual(['gov', 'mil']);
        expect(rules.find(rule => rule.outbound === 'Spotify').site_rules).toEqual(['spotify']);
        const { site_rule_sets } = generateRuleSets(['US Government', 'Spotify']);
        expect(site_rule_sets.find(set => set.tag === 'spotify').url).toContain('geosite-spotify.srs');
    });

    it('generates Clash groups, providers and rules', async () => {
        const built = yaml.load(await new ClashConfigBuilder(input, ['US Government', 'Spotify'], [], null, 'zh-CN', 'test-agent').build());
        expect(built['proxy-groups'].find(item => item.name === group('US Government'))).toBeTruthy();
        expect(built.rules).toContain(`DOMAIN-SUFFIX,gov,${group('US Government')}`);
        expect(built.rules).toContain(`DOMAIN-SUFFIX,mil,${group('US Government')}`);
        expect(built['rule-providers'].spotify.url).toContain('spotify.mrs');
        expect(built.rules).toContain(`RULE-SET,spotify,${group('Spotify')}`);
    });

    it('generates sing-box routes and outbounds', async () => {
        const builder = new SingboxConfigBuilder(input, ['US Government', 'Spotify'], [], null, 'zh-CN', 'test-agent', true);
        await builder.build();
        expect(builder.config.route.rules.find(rule => rule.outbound === group('US Government')).domain_suffix).toEqual(['gov', 'mil']);
        expect(builder.config.route.rules.find(rule => rule.outbound === group('Spotify')).rule_set).toContain('spotify');
        expect(builder.config.outbounds.find(outbound => outbound.tag === group('US Government'))).toBeTruthy();
        expect(builder.config.outbounds.find(outbound => outbound.tag === group('Spotify'))).toBeTruthy();
    });

    it('generates Surge groups and rules', async () => {
        const text = await new SurgeConfigBuilder(input, ['US Government', 'Spotify'], [], null, 'zh-CN', 'test-agent', true).build();
        expect(text).toContain(`${group('US Government')} = select`);
        expect(text).toContain(`DOMAIN-SUFFIX,gov,${group('US Government')}`);
        expect(text).toContain(`DOMAIN-SUFFIX,mil,${group('US Government')}`);
        expect(text).toContain(`spotify.conf,${group('Spotify')}`);
    });

    it('generates subconverter rules and groups', () => {
        const ini = generateSubconverterConfig({ selectedRules: ['US Government', 'Spotify'], lang: 'zh-CN', groupByCountry: false });
        expect(ini).toContain(`ruleset=${group('US Government')},[]DOMAIN-SUFFIX,gov`);
        expect(ini).toContain(`ruleset=${group('US Government')},[]DOMAIN-SUFFIX,mil`);
        expect(ini).toContain(`ruleset=${group('Spotify')},[]GEOSITE,spotify`);
        expect(ini).toContain(`custom_proxy_group=${group('Spotify')}`);
    });
});
