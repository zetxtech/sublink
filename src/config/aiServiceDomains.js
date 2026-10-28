/**
 * Supplemental AI service domains
 *
 * The `AI Services` outbound is built on the remote `category-ai-!cn` rule set, which
 * groups AI vendors by category. Google serves its AI endpoints from shared Google hosts,
 * so Gemini, AI Studio and the Gemini app can end up in the Google or Non-China outbound
 * no matter which rule set version is deployed. These suffixes are emitted as inline
 * domain rules ahead of the rule sets, so AI coverage does not depend on the upstream list.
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

	// Google Play entitlement checks used by the Gemini app
	'play.google.com'
];
