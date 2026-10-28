import { describe, it, expect } from 'vitest';
import yaml from 'js-yaml';
import { createTranslator } from '../src/i18n/index.js';
import { ClashConfigBuilder } from '../src/builders/ClashConfigBuilder.js';
import { SingboxConfigBuilder } from '../src/builders/SingboxConfigBuilder.js';
import { SurgeConfigBuilder } from '../src/builders/SurgeConfigBuilder.js';
import { generateRules, generateSubconverterConfig } from '../src/config/index.js';

/**
 * The `AI Services` outbound relies on the remote `category-ai-!cn` rule set, which does not
 * cover Google's AI endpoints. These tests guard the supplemental domain list that keeps
 * Gemini, AI Studio and their backend endpoints on the AI outbound.
 */

const t = createTranslator('zh-CN');
const AI_GROUP = t('outboundNames.AI Services');

const REQUIRED_DOMAINS = [
	'alkalimakersuite-pa.clients6.google.com',
	'alkalicore-pa.clients6.google.com',
	'signaler-pa.clients6.google.com',
	'gemini.google.com',
	'generativelanguage.googleapis.com',
	'play.google.com'
];

const clashInput = `
proxies:
  - name: Node-A
    type: ss
    server: a.example.com
    port: 443
    cipher: aes-128-gcm
    password: test
`;

describe('AI service rule coverage', () => {
	it('binds the supplemental Google AI domains to the AI Services outbound', () => {
		const rules = generateRules(['AI Services']);
		const aiRule = rules.find(rule => rule.outbound === 'AI Services');

		expect(aiRule).toBeDefined();
		expect(aiRule.site_rules).toContain('category-ai-!cn');
		REQUIRED_DOMAINS.forEach(domain => {
			expect(aiRule.domain_suffix).toContain(domain);
		});
	});

	it('emits inline domain rules before the rule set in Clash configs', async () => {
		const builder = new ClashConfigBuilder(clashInput, ['AI Services'], [], null, 'zh-CN', 'test-agent');
		const built = yaml.load(await builder.build());
		const rules = built.rules;

		const inlineIndex = rules.indexOf(`DOMAIN-SUFFIX,alkalimakersuite-pa.clients6.google.com,${AI_GROUP}`);
		const ruleSetIndex = rules.indexOf(`RULE-SET,category-ai-!cn,${AI_GROUP}`);

		expect(inlineIndex).toBeGreaterThanOrEqual(0);
		expect(ruleSetIndex).toBeGreaterThanOrEqual(0);
		expect(inlineIndex).toBeLessThan(ruleSetIndex);

		REQUIRED_DOMAINS.forEach(domain => {
			expect(rules).toContain(`DOMAIN-SUFFIX,${domain},${AI_GROUP}`);
		});
	});

	it('adds the supplemental domains to sing-box route rules', async () => {
		const builder = new SingboxConfigBuilder(clashInput, ['AI Services'], [], null, 'zh-CN', 'test-agent');
		await builder.build();

		const aiRule = (builder.config.route.rules || []).find(rule =>
			rule.outbound === AI_GROUP && Array.isArray(rule.domain_suffix)
		);

		expect(aiRule).toBeDefined();
		REQUIRED_DOMAINS.forEach(domain => {
			expect(aiRule.domain_suffix).toContain(domain);
		});
	});

	it('adds the supplemental domains to Surge rules', async () => {
		const builder = new SurgeConfigBuilder(clashInput, ['AI Services'], [], null, 'zh-CN', 'test-agent', false);
		const text = await builder.build();

		REQUIRED_DOMAINS.forEach(domain => {
			expect(text).toContain(`DOMAIN-SUFFIX,${domain},${AI_GROUP}`);
		});
	});

	it('adds the supplemental domains to subconverter configs', () => {
		const ini = generateSubconverterConfig({ selectedRules: ['AI Services'], lang: 'zh-CN' });

		REQUIRED_DOMAINS.forEach(domain => {
			expect(ini).toContain(`ruleset=${AI_GROUP},[]DOMAIN-SUFFIX,${domain}`);
		});
	});
});
