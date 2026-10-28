/**
 * Config Module Index
 * Central export point for all configuration modules
 */

// Rule URLs
export {
	SITE_RULE_SET_BASE_URL,
	IP_RULE_SET_BASE_URL,
	CLASH_SITE_RULE_SET_BASE_URL,
	CLASH_IP_RULE_SET_BASE_URL,
	SURGE_SITE_RULE_SET_BASEURL,
	SURGE_IP_RULE_SET_BASEURL
} from './ruleUrls.js';

// Rules
export {
	CUSTOM_RULES,
	UNIFIED_RULES,
	PREDEFINED_RULE_SETS,
	DIRECT_DEFAULT_RULES,
	SITE_RULE_SETS,
	IP_RULE_SETS,
	CLASH_SITE_RULE_SETS,
	CLASH_IP_RULE_SETS
} from './rules.js';

// Supplemental AI service domains
// Reference only; attach these suffixes to the `AI Services` outbound via `aiServiceDomains.js`.
export { AI_SERVICE_DOMAIN_SUFFIX } from './aiServiceDomains.js';

// Rule Generators
export {
	getOutbounds,
	generateRules,
	generateRuleSets,
	generateClashRuleSets
} from './ruleGenerators.js';

// Subconverter Config
export { generateSubconverterConfig } from './subconverterConfig.js';

// Platform Configs
export { SING_BOX_CONFIG, SING_BOX_CONFIG_V1_11 } from './singboxConfig.js';
export { CLASH_CONFIG } from './clashConfig.js';
export { SURGE_CONFIG } from './surgeConfig.js';
