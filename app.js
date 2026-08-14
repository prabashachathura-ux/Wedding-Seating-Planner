const API_URL = 'https://script.google.com/macros/s/AKfycbwcty5eibs-pXHeOO-q1LXkQtUGyj03GMNJaKcOKthbQz-Py1LQ0UAVbw5p6DXxfCl29g/exec';

let guests = [];
let tables = {}; // name -> capacity (default & max 10)
let groupColorMap = {}; 

const PALETTE = [
    '#ef4444', '#f97316', '#10b981', '#0ea5e9', 
    '#8b5cf6', '#ec4899', '#eab308', '#84cc16'
];

window.addEventListener('DOMContentLoaded', () => {
    fetchGuests();
    setupSidebarDropZone(); // Setup the left pane as a drop area for unassigning
});

function showLoading(show) {
    const overlay = document.getElementById('loading-overlay');
    if (overlay) overlay.classList.toggle('active', show);
}

function assignGroupColors() {
    groupColorMap = {};
    let colorIndex = 0;
    
    guests.forEach(g => {
        const gid = g.groupId ? String(g.groupId).trim() : '';
        if (gid && !groupColorMap[gid]) {
            groupColorMap[gid] = PALETTE[colorIndex % PALETTE.length];
            colorIndex++;
        }
    });
}

async function fetchGuests() {
    showLoading(true);
    try {
        const response = await fetch(API_URL);
        const data = await response.json();
        
        if (!Array.isArray(data)) {
            throw new Error(data.message || 'Invalid data format returned from Google Sheet.');
        }
        
        // FAILSAFE: Clean up missing IDs and "null" Group IDs
        guests = data.map((g, index) => {
            if (!g.id || String(g.id).trim() === '' || String(g.id).toLowerCase() === 'null') {
                g.id = index + 1; // Force a unique ID if missing
            }
            if (!g.groupId || String(g.groupId).trim() === '' || String(g.groupId).toLowerCase() === 'null' || String(g.groupId).toLowerCase() === 'undefined') {
                g.groupId = ''; // Treat as individual
            }
            return g;
        });

        assignGroupColors(); 
        
        tables = {};
        guests.forEach(g => {
            if (g.table && g.table !== 'Unassigned' && String(g.table).trim() !== '') {
                const tableName = String(g.table).trim();
                if (!tables[tableName]) tables[tableName] = 10; // DEFAULT TO 10
            }
        });
        
        renderAll();
    } catch (err) {
        alert('Failed to load guest data: ' + err.message);
        console.error(err);
    } finally {
        showLoading(false);
    }
}

// Enable dragging guests back to the sidebar to unassign them
function setupSidebarDropZone() {
    const sidebar = document.querySelector('.sidebar');
    if (!sidebar) return;

    sidebar.addEventListener('dragover', (e) => {
        e.preventDefault(); // allow drop
    });
    
    sidebar.addEventListener('dragenter', (e) => {
        sidebar.style.boxShadow = 'inset 0 0 15px rgba(139, 92, 246, 0.2)'; // Visual cue
    });
    
    sidebar.addEventListener('dragleave', (e) => {
        sidebar.style.boxShadow = '';
    });
    
    sidebar.addEventListener('drop', (e) => {
        e.preventDefault();
        sidebar.style.boxShadow = '';
        
        const guestId = e.dataTransfer.getData('text/plain');
        if (guestId) {
            unassignGuest(guestId);
        }
    });
}

function renderAll() {
    renderStats();
    renderUnseatedGuests();
    renderTables();
}

function renderStats() {
    const total = guests.length;
    const seated = guests.filter(g => g.table && g.table !== 'Unassigned' && String(g.table).trim() !== '').length;
    const unseated = total - seated;
    const brideCount = guests.filter(g => g.side && g.side.toLowerCase() === 'bride').length;
    const groomCount = guests.filter(g => g.side && g.side.toLowerCase() === 'groom').length;

    const elTotal = document.getElementById('stat-total');
    const elSeated = document.getElementById('stat-seated');
    const elUnseated = document.getElementById('stat-unseated');
    const elBride = document.getElementById('stat-bride');
    const elGroom = document.getElementById('stat-groom');

    if (elTotal) elTotal.innerText = total;
    if (elSeated) elSeated.innerText = seated;
    if (elUnseated) elUnseated.innerText = unseated;
    if (elBride) elBride.innerText = brideCount;
    if (elGroom) elGroom.innerText = groomCount;
}

function renderUnseatedGuests() {
    const listContainer = document.getElementById('unseated-guest-list');
    if (!listContainer) return;

    const queryInput = document.getElementById('search-guests');
    const query = queryInput ? queryInput.value.toLowerCase() : '';
    
    listContainer.innerHTML = '';

    const unseated = guests.filter(g => {
        const guestName = g.name ? String(g.name).toLowerCase() : '';
        const isUnassigned = !g.table || g.table === 'Unassigned' || String(g.table).trim() === '';
        const matchesQuery = guestName.includes(query);
        return isUnassigned && matchesQuery;
    });

    if (unseated.length === 0) {
        listContainer.innerHTML = `<p style="text-align:center; color: #64748b; padding: 20px; font-size: 0.85rem;">No unseated guests found.</p>`;
        return;
    }

    unseated.forEach(g => {
        const safeName = g.name ? String(g.name) : 'Unnamed Guest';
        const sideClass = (g.side && g.side.toLowerCase() === 'bride') ? 'bride' : 'groom';
        const groupIdStr = g.groupId; 
        
        let groupBadgeHtml = '';
        if (groupIdStr) {
            const groupColor = groupColorMap[groupIdStr];
            groupBadgeHtml = `<span class="badge" style="background-color: ${groupColor}15; color: ${groupColor}; border: 1px solid ${groupColor}; margin-left: 4px;">👤 ${groupIdStr}</span>`;
        }

        let tableOptions = `<option value="Unassigned">Assign...</option>`;
        Object.keys(tables).forEach(tableName => {
            tableOptions += `<option value="${tableName}">${tableName}</option>`;
        });

        const card = document.createElement('div');
        card.className = 'guest-card';
        card.draggable = true;
        card.addEventListener('dragstart', (e) => {
            e.dataTransfer.setData('text/plain', String(g.id));
        });

        card.innerHTML = `
            <div class="guest-info">
                <span class="name">${safeName}</span><br>
                <div style="margin-top: 4px;">
                    <span class="badge ${sideClass}">${g.side || 'Bride'}</span>
                    ${groupBadgeHtml}
                </div>
            </div>
            <select onchange="assignGuest('${g.id}', this.value)" onclick="event.stopPropagation()">
                ${tableOptions}
            </select>
        `;
        listContainer.appendChild(card);
    });
}

function renderTables() {
    const container = document.getElementById('tables-container');
    if (!container) return;

    container.innerHTML = '';

    const tableNames = Object.keys(tables);
    const tableCountLabel = document.getElementById('table-count-label');
    if (tableCountLabel) {
        tableCountLabel.innerText = `${tableNames.length} table${tableNames.length === 1 ? '' : 's'}`;
    }

    if (tableNames.length === 0) {
        container.innerHTML = `<p style="color: #64748b; font-size: 0.9rem;">No tables created yet. Add a table above to start seating guests.</p>`;
        return;
    }

    tableNames.forEach(tableName => {
        const tableGuests = guests.filter(g => String(g.table).trim() === tableName);
        const capacity = tables[tableName] || 10; 

        const box = document.createElement('div');
        box.className = 'table-box';

        let boxHtml = `
            <div class="table-box-header">
                <h4>${tableName}</h4>
                <div class="table-actions">
                    <button onclick="deleteTable('${tableName}')" title="Delete Table">🗑️</button>
                </div>
            </div>
            <div class="table-arena" 
                 ondragover="allowDrop(event)" 
                 ondragenter="this.classList.add('drag-over')" 
                 ondragleave="this.classList.remove('drag-over')" 
                 ondrop="dropGuest(event, '${tableName}')">
                <div class="table-center-hub">
                    <span>${tableName}</span>
                </div>
        `;

        const radius = 100; 

        let seatArray = new Array(capacity).fill(null);
        let unassignedToSpecificSeat = [];

        tableGuests.forEach(g => {
            let sIdx = parseInt(g.seatNum) - 1;
            if (!isNaN(sIdx) && sIdx >= 0 && sIdx < capacity && !seatArray[sIdx]) {
                seatArray[sIdx] = g;
            } else {
                unassignedToSpecificSeat.push(g);
            }
        });

        unassignedToSpecificSeat.forEach(g => {
            let emptyIdx = seatArray.indexOf(null);
            if (emptyIdx !== -1) {
                seatArray[emptyIdx] = g;
                g.seatNum = emptyIdx + 1;
            }
        });

        for (let i = 0; i < capacity; i++) {
            const angle = (i * 2 * Math.PI) / capacity - Math.PI / 2;
            
            // Calculate offsets from center for dynamic responsive centering
            const offsetX = Math.round(radius * Math.cos(angle)); 
            const offsetY = Math.round(radius * Math.sin(angle));

            const assignedGuest = seatArray[i];

            if (assignedGuest) {
                const sideClass = (assignedGuest.side && assignedGuest.side.toLowerCase() === 'bride') ? 'bride-seat' : 'groom-seat';
                const rawName = assignedGuest.name ? String(assignedGuest.name) : '';
                const displayName = rawName.length > 10 ? rawName.substring(0, 8) + '..' : rawName;
                const groupIdStr = assignedGuest.groupId;
                
                // Use calc(50% ...) to perfectly center the table ring
                let inlineStyle = `left: calc(50% + ${offsetX}px - 27px); top: calc(50% + ${offsetY}px - 27px); z-index: 10; cursor: grab;`;
                if (groupIdStr) {
                    const groupColor = groupColorMap[groupIdStr];
                    inlineStyle += ` border: 2px solid ${groupColor} !important; background-color: ${groupColor}15 !important; color: ${groupColor} !important; font-weight: 700; box-shadow: 0 0 8px ${groupColor}40;`;
                }
                
                const tooltipText = groupIdStr ? `${rawName} (Group: ${groupIdStr})` : rawName;

                boxHtml += `
                    <div class="seat-node ${sideClass}" style="${inlineStyle}" title="${tooltipText}"
                         draggable="true" 
                         ondragstart="event.dataTransfer.setData('text/plain', '${assignedGuest.id}')">
                        <span>${displayName}</span>
                        <div class="remove-btn" onclick="unassignGuest('${assignedGuest.id}')" title="Remove guest">✕</div>
                    </div>
                `;
            } else {
                boxHtml += `
                    <div class="seat-node empty" style="left: calc(50% + ${offsetX}px - 27px); top: calc(50% + ${offsetY}px - 27px); z-index: 5;"
                         ondragover="allowDrop(event)"
                         ondragenter="this.style.borderColor='var(--primary)'; this.style.backgroundColor='#f3e8ff'"
                         ondragleave="this.style.borderColor=''; this.style.backgroundColor=''"
                         ondrop="dropGuestToSeat(event, '${tableName}', ${i + 1})">
                        <span>Empty</span>
                    </div>
                `;
            }
        }

        boxHtml += `
            </div>
            <div class="table-footer">
                <span>Seated: ${tableGuests.length} / ${capacity}</span>
                <span style="color: ${tableGuests.length > capacity ? '#ef4444' : '#10b981'}">${tableGuests.length > capacity ? 'Over Capacity' : 'Available'}</span>
            </div>
        `;

        box.innerHTML = boxHtml;
        container.appendChild(box);
    });
}

function allowDrop(e) {
    e.preventDefault();
}

function dropGuest(e, tableName) {
    e.preventDefault();
    e.currentTarget.classList.remove('drag-over');
    
    const guestId = e.dataTransfer.getData('text/plain');
    if (!guestId) return;

    assignGuest(guestId, tableName);
}

function dropGuestToSeat(e, tableName, seatNum) {
    e.preventDefault();
    e.stopPropagation(); 
    e.currentTarget.style.borderColor = '';
    e.currentTarget.style.backgroundColor = '';

    const guestId = e.dataTransfer.getData('text/plain');
    if (!guestId) return;

    const guest = guests.find(g => String(g.id) === String(guestId));
    if (guest) {
        if (guest.table !== tableName) {
            const currentSeatedCount = guests.filter(g => String(g.table).trim() === tableName).length;
            const capacity = tables[tableName] || 10;
            if (currentSeatedCount >= capacity) {
                alert(`${tableName} has reached its maximum capacity.`);
                return;
            }
        }

        guest.table = tableName;
        guest.seatNum = seatNum; 
        guest.status = 'Seated';
        renderAll();
    }
}

function filterGuests() {
    renderUnseatedGuests();
}

function addTable() {
    const nameInput = document.getElementById('new-table-name');
    const capInput = document.getElementById('new-table-capacity');
    
    if (!nameInput) return;

    const name = nameInput.value.trim();
    
    let capacity = capInput ? parseInt(capInput.value) : 10;
    if (isNaN(capacity)) capacity = 10;

    if (!name) {
        alert('Please enter a table name.');
        return;
    }
    if (tables[name]) {
        alert('A table with this name already exists.');
        return;
    }

    if (capacity > 10) capacity = 10; 

    tables[name] = capacity;
    nameInput.value = '';
    renderAll();
}

function deleteTable(tableName) {
    if (!confirm(`Are you sure you want to delete ${tableName}? Any seated guests will be unassigned.`)) return;

    guests.forEach(g => {
        if (String(g.table).trim() === tableName) {
            g.table = 'Unassigned';
            g.seatNum = '';
            g.status = 'Unseated';
        }
    });

    delete tables[tableName];
    renderAll();
}

function assignGuest(guestId, tableName) {
    if (tableName === 'Unassigned') return;
    
    const guest = guests.find(g => String(g.id) === String(guestId));
    if (!guest) return;

    const currentSeatedCount = guests.filter(g => String(g.table).trim() === tableName).length;
    const capacity = tables[tableName] || 10;
    
    if (guest.table !== tableName && currentSeatedCount >= capacity) {
        alert(`${tableName} has reached its maximum capacity limit of ${capacity} seats.`);
        renderUnseatedGuests();
        return;
    }

    guest.table = tableName;
    guest.seatNum = null; 
    guest.status = 'Seated';
    renderAll();
}

function unassignGuest(guestId) {
    const guest = guests.find(g => String(g.id) === String(guestId));
    if (guest) {
        guest.table = 'Unassigned';
        guest.seatNum = '';
        guest.status = 'Unseated';
        renderAll();
    }
}

async function saveChanges() {
    showLoading(true);
    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            body: JSON.stringify(guests)
        });
        const result = await response.json();
        if (result && result.result === 'success') {
            alert('Seating plan successfully saved to Google Sheets!');
        } else {
            alert('Error saving changes: ' + (result ? result.message : 'Unknown error'));
        }
    } catch (err) {
        alert('Network error while saving to Google Sheets.');
        console.error(err);
    } finally {
        showLoading(false);
    }
}