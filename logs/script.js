const from = document.querySelector('#from');
const to = document.querySelector('#to');
const versions = document.querySelector('#versions');
const updates = document.querySelector('#updates');
const important = document.querySelector('#important');

function roman(text) {
    const values = {i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000};
    const digits = Array.from(text.toLowerCase(), c => values[c] || 0);
    return digits.reduce((sum, value, i) => sum + (value < digits[i + 1] ? -value : value), 0);
}

function comparePages(a, b) {
    return a.page - b.page || roman(a.page1 || '') - roman(b.page1 || '');
}

function init(data) {
    const keys = Object.keys(data).sort((a, b) =>
        Number(a === '未公布') - Number(b === '未公布') || a.localeCompare(b, 'zh-CN', {numeric: true}));
    if (!keys.length) {
        updates.textContent = '暂无记录';
        return;
    }

    function render() {
        const start = Number(from.value) + 1;
        const end = Number(to.value);
        [...versions.children].forEach((button, index) =>
            button.setAttribute('aria-pressed', index >= start && index <= end));
        const rows = keys.slice(start, end + 1).flatMap(key => data[key])
            .filter(item => !important.checked || item.type === 1)
            .sort(comparePages);
        updates.replaceChildren();
        for (const item of rows) {
            const row = node('div', item.type === 1 ? 'row important' : 'row');
            row.append(typeBadge(item.type), node('span', 'page', item.page || item.page1),
                node('span', '', item.pre), node('span', 'arrow', '›'), node('span', '', item.post));
            updates.append(row);
        }
        if (!rows.length) updates.append(node('p', 'muted', '暂无记录'));
    }

    function selectRange(start, end) {
        from.value = start;
        to.replaceChildren();
        for (let i = start + 1; i < keys.length; i++) to.add(new Option(keys[i], i));
        to.value = Math.max(start + 1, end);
        render();
    }

    from.add(new Option('早期版本', -1));
    keys.forEach((key, i) => {
        const button = node('button', '', key);
        button.onclick = () => {
            selectRange(i - 1, i);
            if (updates.getBoundingClientRect().top < 0) window.scrollTo(0, 0);
        };
        versions.append(button);
        if (i < keys.length - 1) from.add(new Option(key, i));
    });
    from.onchange = () => selectRange(Number(from.value), Number(to.value));
    to.onchange = important.onchange = render;
    selectRange(keys.length - 2, keys.length - 1);
}

fetch('logs.json', {cache: 'no-cache'}).then(response => response.json()).then(init).catch(() => {
    updates.textContent = '更新记录加载失败，请刷新重试。';
});
