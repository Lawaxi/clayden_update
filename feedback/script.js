const API = 'https://notes.lawaxi.net/clayden/';
const HISTORY = 'clayden.feedback.v1';
const $ = id => document.getElementById(id);
const form = $('feedback');
const admin = $('admin');
let token = '';

const bookPage = $('page');
const pdfPage = $('pdf-page');
const romanPages = 'i ii iii iv v vi vii viii ix x xi xii xiii xiv xv xvi xvii xviii xix xx xxi xxii xxiii xxiv xxv xxvi'.split(' ');
const bookByPdf = new Map();
const pdfByBook = new Map();

function addPages(first, last, label) {
    for (let pdf = first; pdf <= last; pdf++) {
        const book = label(pdf);
        bookByPdf.set(String(pdf), book);
        pdfByBook.set(book.toLowerCase(), String(pdf));
    }
}

addPages(1, 4, () => 'Cover');
addPages(5, 30, pdf => romanPages[pdf - 5]);
addPages(31, 1211, pdf => String(pdf - 30));
addPages(1213, 1244, pdf => '1e50 ' + (pdf + 168));
addPages(1246, 1298, pdf => String(pdf - 64));
pdfByBook.set('cover', '1–4');
bookByPdf.set('1–4', 'Cover');

function pageKey(value) {
    return value.normalize('NFKC').trim().toLowerCase()
        .replace(/^0+(?=\d)/, '').replace(/^1e50\s*(?=\d)/, '1e50 ').replace(/^1\s*[-–]\s*4$/, '1–4');
}

function syncPages(source, finalize = false) {
    const fromPdf = source === pdfPage;
    const other = fromPdf ? bookPage : pdfPage;
    const key = pageKey(source.value);
    other.value = (fromPdf ? bookByPdf : pdfByBook).get(key) || '';
    if (finalize && other.value) {
        source.value = fromPdf ? key : bookByPdf.get(pdfPage.value);
    }
    const invalid = source.value !== '' && !other.value;
    const error = invalid ? (fromPdf ? '该 PDF 页没有对应的书本页码' : '请检查页码') : '';
    bookPage.required = !(fromPdf && invalid);
    other.setCustomValidity('');
    source.setCustomValidity(error);
    $('page-error').textContent = error;
    $('page-error').hidden = !error;
}

for (const input of [bookPage, pdfPage]) {
    input.oninput = () => syncPages(input);
    input.onchange = () => syncPages(input, true);
}

async function request(path, data, signal) {
    const controller = signal ? null : new AbortController();
    const timeout = signal ? null : setTimeout(() => controller.abort(), data ? 20000 : 12000);
    const options = {credentials: 'omit', cache: 'no-store', signal: signal || controller.signal};
    if (data) {
        options.method = 'POST';
        options.headers = {'Content-Type': 'application/json'};
        options.body = JSON.stringify(data);
    }
    let response, result;
    try {
        response = await fetch(API + path, options);
        result = await response.json();
    } catch {
        throw new Error('连接失败，请稍后重试');
    } finally {
        clearTimeout(timeout);
    }
    if (!response.ok) throw new Error(result.error || '请求失败');
    return result;
}

function records(target, items, onRemove) {
    target.replaceChildren();
    if (!items.length) {
        target.append(node('p', 'muted', '暂无记录'));
        return;
    }
    const table = node('table', '');
    const header = table.createTHead().insertRow();
    const titles = ['提交时间', '页码 / 定位', '原文', '修改', onRemove ? '名字 / 邮箱' : '名字'];
    if (onRemove) titles.push('操作');
    for (const title of titles) header.append(node('th', '', title));
    const body = table.createTBody();
    for (const item of items) {
        const row = body.insertRow();
        row.insertCell().append(node('time', '', item.submitted_at));
        const page = row.insertCell();
        page.append(typeBadge(item.type), document.createTextNode(item.page), node('small', '', item.location));
        for (const text of [item.pre, item.post, item.name || '匿名']) {
            const cell = row.insertCell();
            cell.dataset.label = titles[cell.cellIndex];
            cell.textContent = text;
        }
        if (onRemove) {
            if (item.email) row.cells[4].append(node('small', '', item.email));
            const button = node('button', '', '删除');
            button.onclick = () => onRemove(item);
            row.insertCell().append(button);
        }
    }
    target.append(table);
}

function historyItems() {
    const items = JSON.parse(localStorage.getItem(HISTORY) || '[]');
    return Array.isArray(items) ? items.filter(item => item && [0, 1].includes(item.type)) : [];
}

function showMessage(text, error = false) {
    $('message').textContent = text;
    $('message').classList.toggle('error', error);
}

async function refresh() {
    const button = $('refresh');
    button.disabled = $('submit').disabled = true;
    button.textContent = '加载中';
    token = $('code').value = '';
    try {
        const data = await request('captcha');
        const image = new Image(120, 40);
        image.alt = '验证码';
        image.src = data.image;
        await image.decode();
        button.replaceChildren(image);
        token = data.token;
        $('submit').disabled = false;
    } catch {
        button.textContent = '点击重试';
    } finally {
        button.disabled = false;
    }
}

$('refresh').onclick = refresh;
const slider = document.querySelector('.options');
const choices = slider.querySelectorAll('input');
choices.forEach((input, index) => input.after(typeBadge(index)));

let drag = null;
slider.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0 || $('fields').disabled) return;
    drag = {id: event.pointerId, start: event.clientX, bounds: slider.getBoundingClientRect()};
};
slider.onpointermove = event => {
    if (drag?.id !== event.pointerId || !event.buttons) return;
    if (!drag.active && Math.abs(event.clientX - drag.start) < 4) return;
    drag.active = true;
    slider.setPointerCapture(event.pointerId);
    slider.classList.add('dragging');
    const fraction = (event.clientX - drag.bounds.left) / drag.bounds.width;
    slider.style.setProperty('--slide', Math.max(0, Math.min(100, fraction * 200 - 50)) + '%');
};
function finishSlide(event) {
    if (drag?.id !== event.pointerId) return;
    if (event.type === 'pointerup' && (drag.active || event.pointerType === 'touch')) {
        const right = event.clientX >= drag.bounds.left + drag.bounds.width / 2;
        const choice = choices[right ? 1 : 0];
        choice.click();
        choice.focus({preventScroll: true});
    }
    slider.classList.remove('dragging');
    drag = null;
}
slider.onpointerup = slider.onpointercancel = finishSlide;
slider.onlostpointercapture = event => {
    if (event.target === slider) finishSlide(event);
};

form.oninput = () => showMessage('');
form.onsubmit = async event => {
    event.preventDefault();
    if (!token || $('fields').disabled) return;
    const values = Object.fromEntries(new FormData(form));
    const page = pageKey(values.page);
    values.page = page === 'cover' ? 'Cover' : page;
    for (const key of ['page', 'location', 'pre', 'post']) {
        if (!values[key].trim()) {
            $(key).focus();
            showMessage('请填写完整', true);
            return;
        }
    }
    const {code, email, ...item} = values;
    item.type = Number(item.type);
    $('fields').disabled = true;
    showMessage('提交中…');
    try {
        const receipt = await request('submit', {...item, email, token, code});
        form.reset();
        syncPages(bookPage);
        $('name').value = item.name;
        $('email').value = email;
        try {
            const items = [{...item, ...receipt}, ...historyItems()];
            localStorage.setItem(HISTORY, JSON.stringify(items));
            records($('local-list'), items);
            showMessage('提交成功');
        } catch {
            showMessage('提交成功，本机记录未保存', true);
        }
        $('fields').disabled = false;
        if (matchMedia('(pointer: fine)').matches) $('page').focus();
    } catch (error) {
        showMessage(error.message, true);
        $('fields').disabled = false;
        $('code').focus();
    } finally {
        refresh();
    }
};

try {
    records($('local-list'), historyItems());
} catch {
    $('local-list').textContent = '无法读取本机记录';
}
refresh();

let taps = [];
$('page-label').onclick = event => {
    const now = performance.now();
    taps = taps.filter(t => now - t < 1300);
    taps.push(now);
    if (taps.length === 3) {
        event.preventDefault();
        taps = [];
        admin.showModal();
        $('password').focus();
    }
};

let password = '';
let current = 1;
let pending;
async function load(page, removeId) {
    if (pending) return;
    const controller = new AbortController();
    pending = controller;
    const timeout = setTimeout(() => controller.abort(), 20000);
    const post = (path, data) => request('admin/' + path, {...data, password}, controller.signal);
    $('admin-status').textContent = '';
    try {
        if (removeId) await post('delete', {id: removeId});
        let result = await post('list', {page});
        if (!result.items.length && page > 1) result = await post('list', {page: --page});
        if (pending !== controller) return;
        current = page;
        $('auth').hidden = true;
        $('password').value = '';
        $('inbox').hidden = false;
        records($('admin-list'), result.items, item => {
            if (!pending && confirm('删除第 ' + item.page + ' 页的这条反馈？')) load(current, item.id);
        });
        $('pager').hidden = current === 1 && !result.more;
        $('current').textContent = '第 ' + current + ' 页';
        $('previous').disabled = current === 1;
        $('next').disabled = !result.more;
        if (!removeId) admin.scrollTop = 0;
    } catch (error) {
        if (pending !== controller) return;
        password = '';
        $('auth').hidden = false;
        $('inbox').hidden = true;
        $('admin-list').replaceChildren();
        $('admin-status').textContent = error.message;
        $('password').select();
    } finally {
        clearTimeout(timeout);
        if (pending === controller) pending = null;
    }
}

$('auth').onsubmit = event => {
    event.preventDefault();
    if (pending) return;
    password = $('password').value;
    load(1);
};
$('previous').onclick = () => load(current - 1);
$('next').onclick = () => load(current + 1);
$('close').onclick = () => admin.close();
admin.onclose = () => {
    pending?.abort();
    pending = null;
    $('password').value = password = '';
    $('auth').hidden = false;
    $('inbox').hidden = true;
    $('admin-list').replaceChildren();
    $('admin-status').textContent = '';
};
