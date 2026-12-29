function node(tag, className, text) {
    const element = document.createElement(tag);
    element.className = className;
    if (text != null) element.textContent = text;
    return element;
}

function typeBadge(type) {
    const badge = node('span', 'badge type-' + type);
    badge.setAttribute('role', 'img');
    badge.title = type === 1 ? '1 · 重要' : '0 · 一般';
    badge.setAttribute('aria-label', badge.title);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const use = document.createElementNS(svg.namespaceURI, 'use');
    use.setAttribute('href', '../icons.svg#type' + type);
    svg.append(use);
    badge.append(svg);
    return badge;
}
