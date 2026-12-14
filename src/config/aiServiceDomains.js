/**
 * Supplemental AI service domains
 *
 * Major AI providers use explicit suffixes ahead of the broader AI category rule set,
 * keeping each provider independently routable.
 *
 * Sources: MetaCubeX/meta-rules-dat geo/geosite/google-gemini, community AI rule lists
 * (fmz200/wool_scripts, Moli-X/Resources, deezertidal/QuantumultX-Rewrite, Repcz/Tool),
 * plus the Google client endpoints used by the Gemini app and the AI Studio sign-in flow.
 */

export const AI_SERVICE_DOMAIN_SUFFIX = [
	// Gemini, AI Studio and other Google AI frontends
	'gemini.google',
	'gemini.google.com',
	'gemini.gstatic.com',
	'bard.google.com',
	'aistudio.google.com',
	'makersuite.google.com',
	'ai.google.dev',
	'ai.studio',
	'generativeai.google',
	'labs.google',
	'labs.google.com',
	'jules.google',
	'jules.google.com',
	'notebook.google',
	'notebook.google.com',
	'notebooklm.google',
	'notebooklm.google.com',
	'antigravity.google',
	'antigravity-unleash.goog',
	'opal.google',
	'opal.google.com',
	'flow.google',
	'flow.google.com',
	'stitch.withgoogle.com',
	'deepmind.com',
	'deepmind.google',

	// Google AI backend endpoints
	'alkalicore-pa.clients6.google.com',
	'alkalimakersuite-pa.clients6.google.com',
	'webchannel-alkalimakersuite-pa.clients6.google.com',
	'geminiweb-pa.clients.google.com',
	'geminiweb-pa.clients6.google.com',
	'appsgenaiserver-pa.clients.google.com',
	'appsgenaiserver-pa.clients6.google.com',
	'appsgenaiserver-pa.googleapis.com',
	'signaler-pa.clients6.google.com',
	'people-pa.clients6.google.com',
	'waa-pa.clients6.google.com',
	'cloudaicompanion.googleapis.com',
	'cloudcode-pa.googleapis.com',
	'daily-cloudcode-pa.googleapis.com',
	'notebooklm-pa.googleapis.com',
	'notebooklm.googleapis.com',
	'antigravity-pa.googleapis.com',
	'antigravity.googleapis.com',
	'aicode.googleapis.com',
	'aida.googleapis.com',
	'aisandbox-pa.googleapis.com',
	'robinfrontend-pa.googleapis.com',
	'proactivebackend-pa.googleapis.com',
	'generativelanguage.googleapis.com',
	'geller-pa.googleapis.com',
	'labstailwind.pa.googleapis.com',
	'developerprofiles-pa.googleapis.com',
	'content-developerprofiles-pa.googleapis.com',

];

export const AI_SERVICE_RULES = [
	{ name: 'Gemini', domain_suffix: AI_SERVICE_DOMAIN_SUFFIX },
	{ name: 'ChatGPT', domain_suffix: ['chatgpt.com', 'chat.com', 'openai.com', 'oaistatic.com', 'oaiusercontent.com', 'sora.com'] },
	{ name: 'Claude', domain_suffix: ['claude.ai', 'claude.com', 'anthropic.com', 'claudeusercontent.com'] },
	{ name: 'Grok', domain_suffix: ['grok.com', 'x.ai'] },
	{ name: 'Muse', domain_suffix: ['muse.ai', 'ai.meta.com'] },
	{ name: 'Meta AI', domain_suffix: ['meta.ai'] },
	{ name: 'Perplexity', domain_suffix: ['perplexity.ai', 'perplexity.com'] },
	{ name: 'Copilot', domain_suffix: ['copilot.com', 'copilot.microsoft.com', 'copilot.cloud.microsoft'] },
	{ name: 'DeepSeek', domain_suffix: ['deepseek.com'] },
	{ name: 'Mistral', domain_suffix: ['mistral.ai'] },
	{ name: 'Poe', domain_suffix: ['poe.com', 'poecdn.net'] },
	{ name: 'OpenRouter', domain_suffix: ['openrouter.ai'] },
	{ name: 'Character AI', domain_suffix: ['character.ai'] },
	{ name: 'Manus', domain_suffix: ['manus.im'] },
	{ name: 'Other AI Services', site_rules: ['category-ai-!cn'] }
];

export const AI_SERVICE_GROUP_NAMES = new Set(AI_SERVICE_RULES.map(rule => rule.name));
