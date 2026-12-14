export function parseProxyServerNameserverPolicy(raw, loadYaml) {
    if (typeof raw !== 'string' || raw.split(/\r?\n/).every(line => !line.trim() || line.trim().startsWith('#'))) return {};
    let policy = loadYaml(raw);
    if (policy === undefined) return {};
    const isMapping = value => Object.prototype.toString.call(value) === '[object Object]';
    if (!isMapping(policy)) throw new Error('Expected a YAML mapping of domain patterns to DNS servers');
    const field = 'proxy-server-nameserver-policy';
    if (Object.hasOwn(policy, field)) {
        if (Object.keys(policy).length !== 1 || !isMapping(policy[field])) throw new Error('Expected only the proxy-server-nameserver-policy mapping');
        policy = policy[field];
    }
    return Object.fromEntries(Object.entries(policy).map(([pattern, servers]) => {
        if (!pattern.trim() || ['__proto__', 'constructor', 'prototype'].includes(pattern.trim())) throw new Error('Invalid domain pattern');
        const list = Array.isArray(servers) ? servers : [servers];
        if (!list.length || list.some(server => typeof server !== 'string' || !server.trim())) throw new Error('Each domain pattern must have at least one non-empty DNS server string');
        return [pattern.trim(), Array.isArray(servers) ? list.map(server => server.trim()) : list[0].trim()];
    }));
}
