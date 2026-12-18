const rooms = [
    { id: 'living', name: 'Living', type: 'living', width: 5.8, length: 4.4 },
    { id: 'kitchen', name: 'Kitchen', type: 'kitchen', width: 3.6, length: 3.4 },
    { id: 'bedroom', name: 'Bedroom', type: 'bedroom', width: 4.4, length: 3.8 },
    { id: 'study', name: 'Study', type: 'office', width: 3.2, length: 2.8 },
    { id: 'bathroom', name: 'Bathroom', type: 'bathroom', width: 2.6, length: 2.4 }
];
const relationships = [
    { sourceId: 'living', targetId: 'kitchen', kind: 'adjacent' },
    { sourceId: 'bedroom', targetId: 'bathroom', kind: 'adjacent' },
    { sourceId: 'study', targetId: 'living', kind: 'separate' }
];
const elements = Object.fromEntries(
    ['brief', 'rooms', 'relationships', 'add-room', 'add-rule', 'compare', 'status', 'schemes', 'scale-label']
        .map(id => [id, document.getElementById(id)])
);
const planColors = ['#d9e3ce', '#f4dfb9', '#d7e2e6', '#e5d9ed', '#e7dcc8', '#d2e4da', '#e9d4c7', '#dde0f2'];
const area = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
let nextRoom = 1;
let editVersion = 0;
let hasResult = false;

function el(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
}

function edited() {
    editVersion++;
    if (hasResult) elements.status.textContent = 'Brief updated. Compare again to refresh the plans.';
}

function removeButton(label, handler, disabled = false) {
    const node = el('button', 'remove', '×');
    node.type = 'button';
    node.disabled = disabled;
    node.setAttribute('aria-label', label);
    node.addEventListener('click', handler);
    return node;
}

function select(label, entries, selected) {
    const node = el('select');
    node.setAttribute('aria-label', label);
    for (const [value, title] of entries) {
        const option = el('option', '', title);
        option.value = value;
        node.append(option);
    }
    node.value = selected;
    return node;
}

function renderInputs() {
    elements.rooms.replaceChildren();
    for (const [index, room] of rooms.entries()) {
        const row = el('div', 'room-row');
        for (const [key, label] of [['name', 'name'], ['width', 'width in metres'], ['length', 'depth in metres']]) {
            const input = el('input');
            input.setAttribute('aria-label', `Room ${index + 1} ${label}`);
            input.required = true;
            input.value = room[key];
            if (key === 'name') input.maxLength = 40;
            else {
                input.type = 'number';
                input.min = '2.4';
                input.max = '11';
                input.step = '0.1';
            }
            input.addEventListener('input', () => {
                room[key] = key === 'name' ? input.value : input.valueAsNumber;
                edited();
            });
            if (key === 'name') input.addEventListener('change', renderRelationships);
            row.append(input);
        }
        row.append(removeButton(`Remove ${room.name}`, () => {
            rooms.splice(index, 1);
            for (let i = relationships.length - 1; i >= 0; i--) {
                if ([relationships[i].sourceId, relationships[i].targetId].includes(room.id)) relationships.splice(i, 1);
            }
            renderInputs();
            edited();
        }, rooms.length <= 2));
        elements.rooms.append(row);
    }
    elements['add-room'].disabled = rooms.length >= 8;
    renderRelationships();
}

function renderRelationships() {
    elements.relationships.replaceChildren();
    const roomOptions = rooms.map(room => [room.id, room.name.trim() || 'Unnamed room']);
    for (const [index, rule] of relationships.entries()) {
        const row = el('div', 'rule');
        const fields = [
            ['sourceId', roomOptions],
            ['kind', [['adjacent', 'Beside'], ['separate', 'Separate']]],
            ['targetId', roomOptions]
        ];
        for (const [field, options] of fields) {
            const label = { sourceId: 'first room', kind: 'preference', targetId: 'second room' }[field];
            const input = select(`Relationship ${index + 1} ${label}`, options, rule[field]);
            input.addEventListener('change', () => {
                rule[field] = input.value;
                edited();
                updateAddRule();
            });
            row.append(input);
        }
        row.append(removeButton(`Remove relationship ${index + 1}`, () => {
            relationships.splice(index, 1);
            renderRelationships();
            edited();
        }));
        elements.relationships.append(row);
    }
    updateAddRule();
}

function unusedPair() {
    for (const [index, first] of rooms.entries()) {
        for (const second of rooms.slice(index + 1)) {
            if (!relationships.some(r => [r.sourceId, r.targetId].includes(first.id) && [r.sourceId, r.targetId].includes(second.id))) {
                return { sourceId: first.id, targetId: second.id };
            }
        }
    }
    return null;
}

function updateAddRule() {
    elements['add-rule'].disabled = !unusedPair();
}

elements['add-room'].addEventListener('click', () => {
    rooms.push({ id: `space-${nextRoom++}`, name: 'New space', type: 'office', width: 3.2, length: 3 });
    renderInputs();
    elements.rooms.lastElementChild.querySelector('input').select();
    edited();
});

elements['add-rule'].addEventListener('click', () => {
    const pair = unusedPair();
    if (!pair) return;
    relationships.push({ ...pair, kind: 'adjacent' });
    renderRelationships();
    elements.relationships.lastElementChild.querySelector('select').focus();
    edited();
});

function drawPlan(canvas, rooms, colors, extent, available) {
    const width = available.width;
    const height = available.height;
    if (!width || !height) return;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const ctx = canvas.getContext('2d');
    ctx.scale(ratio, ratio);
    const scale = Math.min((width - 38) / extent.width, (height - 50) / extent.depth);
    if (scale <= 0) return;
    for (const room of rooms) {
        const x = width / 2 + room.bounds.minX * scale;
        const y = height / 2 + room.bounds.minZ * scale;
        const w = room.width * scale;
        const h = room.length * scale;
        ctx.fillStyle = colors.get(room.id);
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = '#384539';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(x, y, w, h);
        const fontSize = Math.min(13, Math.max(9, w / 7));
        ctx.fillStyle = '#24362a';
        ctx.font = `600 ${fontSize}px "DM Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(room.name, x + w / 2, y + h / 2 - 5, Math.max(1, w - 6));
        ctx.font = '10px "DM Sans", sans-serif';
        ctx.fillText(`${area.format(room.area)} m²`, x + w / 2, y + h / 2 + 10, Math.max(1, w - 6));
    }
    ctx.fillStyle = '#344e3d';
    ctx.fillRect(12, height - 16, scale * 2, 2);
    ctx.font = '10px "DM Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('2 m', 14 + scale * 2, height - 15);
}

let planObserver;
function renderSchemes(schemes, program) {
    const allRooms = schemes.flatMap(scheme => scheme.rooms);
    const extent = {
        width: 2 * Math.max(...allRooms.flatMap(room => [Math.abs(room.bounds.minX), Math.abs(room.bounds.maxX)])),
        depth: 2 * Math.max(...allRooms.flatMap(room => [Math.abs(room.bounds.minZ), Math.abs(room.bounds.maxZ)]))
    };
    const names = new Map(program.map(room => [room.id, room.name]));
    const colors = new Map(program.map((room, index) => [room.id, planColors[index]]));
    planObserver?.disconnect();
    const drawItems = [];
    planObserver = new ResizeObserver(() => {
        const boxes = drawItems.map(({ plan }) => plan.getBoundingClientRect());
        const available = { width: Math.min(...boxes.map(b => b.width)), height: Math.min(...boxes.map(b => b.height)) };
        drawItems.forEach(({ canvas, rooms }) => drawPlan(canvas, rooms, colors, extent, available));
    });
    elements.schemes.replaceChildren();
    for (const scheme of schemes) {
        const card = el('article', 'scheme');
        const header = el('header', 'scheme-header');
        const matched = scheme.checks.filter(check => check.met).length;
        header.append(el('h3', '', scheme.title));
        if (scheme.checks.length) header.append(el('span', '', `${matched}/${scheme.checks.length} preferences met`));
        const plan = el('div', 'plan');
        const canvas = el('canvas');
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', `${scheme.title}. ${scheme.rooms.map(room => `${room.name}, ${area.format(room.area)} square metres`).join('. ')}`);
        plan.append(canvas);
        const facts = el('dl', 'facts');
        for (const [label, value] of [
            ['Room area', `${area.format(scheme.roomArea)} m²`],
            ['Envelope', `${area.format(scheme.envelopeArea)} m²`],
            ['Envelope filled', `${Math.round(scheme.compactness * 100)}%`]
        ]) {
            const group = el('div');
            group.append(el('dt', '', label), el('dd', '', value));
            facts.append(group);
        }
        const checks = el('ul', 'checks');
        for (const check of scheme.checks) {
            const item = el('li', check.met ? '' : 'unmet');
            const icon = el('span', 'check-icon', check.met ? '✓' : '!');
            icon.setAttribute('aria-hidden', 'true');
            const expected = check.kind === 'adjacent' ? 'beside' : 'separate from';
            const evidence = check.sharedWall ? `${area.format(check.sharedWall)} m shared wall` : 'no shared wall';
            item.append(icon, el('span', '', `${names.get(check.sourceId)} ${expected} ${names.get(check.targetId)} · ${evidence} (${check.met ? 'met' : 'unmet'})`));
            checks.append(item);
        }
        card.append(header, plan, facts);
        if (checks.childElementCount) card.append(checks);
        elements.schemes.append(card);
        drawItems.push({ plan, canvas, rooms: scheme.rooms });
        planObserver.observe(plan);
    }
    elements['scale-label'].textContent = 'Matched scale';
}

elements.brief.addEventListener('submit', async event => {
    event.preventDefault();
    const program = rooms.map(room => ({ ...room }));
    const submittedVersion = editVersion;
    elements.compare.disabled = true;
    elements.status.textContent = 'Comparing plans…';
    try {
        const response = await fetch('/api/studio/compare', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ rooms: program, relationships })
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'The comparison failed.');
        renderSchemes(data.schemes, program);
        hasResult = true;
        elements.status.textContent = submittedVersion === editVersion ? 'Plans updated.' : 'Brief updated. Compare again to refresh the plans.';
    } catch (error) {
        elements.status.textContent = error.message;
    } finally {
        elements.compare.disabled = false;
    }
});

renderInputs();
elements.brief.requestSubmit();
