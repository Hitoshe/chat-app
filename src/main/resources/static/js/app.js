let stompClient = null;
let currentUser = null;
let currentRoomId = null;
let currentConversation = null;
let currentSubscription = null;
let activeChats = new Map();
let activeGroups = new Map();
let knownUsers = new Map();

const croppedUploads = {
    avatar: null,
    card: null
};

const cropState = {
    kind: null,
    objectUrl: null,
    cropper: null
};

window.onload = () => {
    document.getElementById('msg-input').addEventListener('keypress', (event) => {
        if (event.key === 'Enter') {
            sendMessage();
        }
    });

    bootstrapApp();
};

async function bootstrapApp() {
    try {
        currentUser = await fetchJson('/api/users/me', {}, false);
        initApp();
    } catch {
        renderLoggedOutState();
    }
}

async function auth(mode) {
    const username = document.getElementById('log-user').value.trim();
    const password = document.getElementById('log-pass').value;
    const email = document.getElementById('log-email').value.trim();

    if (!username || !password) {
        alert('Username and password are required.');
        return;
    }

    if (mode === 'register' && !email) {
        alert('Email is required to create an account.');
        return;
    }

    try {
        const user = await fetchJson(`/api/users/${mode}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password, email })
        }, false);

        currentUser = user;
        initApp();
    } catch (error) {
        alert(error.message || 'Access denied.');
    }
}

function initApp() {
    document.getElementById('auth-overlay').classList.add('hidden');
    document.getElementById('top-nav').classList.remove('hidden');
    document.getElementById('admin-link').classList.toggle('hidden', currentUser.role !== 'ADMIN');

    showView('chats', document.getElementById('nav-chats'));
    renderCurrentUserProfile();
    connectSocket();
    loadUserGroups();
    loadActiveChatsFromStorage();
}

function renderLoggedOutState() {
    currentUser = null;
    currentRoomId = null;
    currentConversation = null;
    activeChats.clear();
    activeGroups.clear();
    knownUsers.clear();
    disconnectSocket();
    showCard(false);
    document.getElementById('auth-overlay').classList.remove('hidden');
    document.getElementById('top-nav').classList.add('hidden');
    document.getElementById('message-area').innerHTML = '';
    document.getElementById('search-results').innerHTML = '';
}

function renderCurrentUserProfile() {
    document.getElementById('prof-username').value = currentUser.username || '';
    document.getElementById('prof-status').value = currentUser.status || '';
    document.getElementById('prof-email').value = currentUser.email || '';

    updatePreviewBox('avatar', currentUser.avatarUrl);
    updatePreviewBox('card', currentUser.cardUrl);
}

function getChatStorageKey() {
    return currentUser ? `pigeon_active_chat_ids_${currentUser.id}` : 'pigeon_active_chat_ids';
}

function saveActiveChatsToStorage() {
    const ids = Array.from(activeChats.keys());
    localStorage.setItem(getChatStorageKey(), JSON.stringify(ids));
}

async function loadActiveChatsFromStorage() {
    const savedIds = localStorage.getItem(getChatStorageKey());
    if (!savedIds) {
        renderSidebar();
        return;
    }

    try {
        const ids = JSON.parse(savedIds);
        const users = await fetchJson('/api/users/directory');
        cacheUsers(users);
        users.forEach((user) => {
            if (ids.includes(user.id) && String(user.id) !== String(currentUser.id)) {
                activeChats.set(user.id, user);
            }
        });
        renderSidebar();
    } catch (error) {
        console.error(error);
    }
}

function connectSocket() {
    disconnectSocket();

    const socket = new SockJS('/ws-chat');
    stompClient = Stomp.over(socket);
    stompClient.debug = null;
    stompClient.connect({}, () => {
        stompClient.subscribe(`/topic/user.${currentUser.id}`, async (output) => {
            const message = JSON.parse(output.body);
            if (message.senderId && String(message.senderId) !== String(currentUser.id)) {
                await addChatById(message.senderId);
            }
        });

        if (currentRoomId) {
            subscribeToCurrentRoom();
        }
    });
}

function disconnectSocket() {
    if (currentSubscription) {
        currentSubscription.unsubscribe();
        currentSubscription = null;
    }

    if (stompClient && stompClient.connected) {
        stompClient.disconnect();
    }
    stompClient = null;
}

function subscribeToCurrentRoom() {
    if (!stompClient || !stompClient.connected || !currentRoomId) {
        return;
    }

    if (currentSubscription) {
        currentSubscription.unsubscribe();
    }

    currentSubscription = stompClient.subscribe(`/topic/room.${currentRoomId}`, (output) => {
        renderMsg(JSON.parse(output.body));
    });
}

async function addChatById(id) {
    if (String(id) === String(currentUser.id)) {
        return;
    }

    if (knownUsers.has(id)) {
        activeChats.set(id, knownUsers.get(id));
        saveActiveChatsToStorage();
        renderSidebar();
        return;
    }

    const users = await fetchJson('/api/users/directory');
    cacheUsers(users);
    const user = users.find((candidate) => candidate.id === id);
    if (user) {
        activeChats.set(user.id, user);
        saveActiveChatsToStorage();
        renderSidebar();
    }
}

function selectChat(target, isGroup = false) {
    if (!currentUser) {
        return;
    }

    if (!isGroup && String(target.id) === String(currentUser.id)) {
        return;
    }

    document.getElementById('message-area').innerHTML = '';

    if (isGroup) {
        currentConversation = { type: 'group', data: target };
        currentRoomId = target.id;
        activeGroups.set(target.id, target);
    } else {
        currentConversation = { type: 'direct', data: target };
        currentRoomId = getDirectRoomId(currentUser.id, target.id);
        activeChats.set(target.id, target);
        saveActiveChatsToStorage();
    }

    renderConversationCard();
    subscribeToCurrentRoom();
    loadHistory();
    renderSidebar();
}

function renderConversationCard() {
    if (!currentConversation) {
        showCard(false);
        return;
    }

    const card = document.getElementById('player-card');
    const targetAvatar = document.getElementById('target-avatar');
    const targetName = document.getElementById('target-name');
    const targetMeta = document.getElementById('target-meta');
    const targetStatus = document.getElementById('target-status');
    const targetKind = document.getElementById('target-kind');

    if (currentConversation.type === 'group') {
        const group = currentConversation.data;
        card.style.backgroundImage = 'linear-gradient(180deg, rgba(255,70,85,0.16), rgba(0,245,212,0.14))';
        targetAvatar.style.backgroundImage = 'none';
        targetAvatar.textContent = getInitials(group.name);
        targetName.textContent = group.name;
        targetMeta.textContent = `${group.memberIds?.length || 1} members`;
        targetStatus.textContent = 'Group space';
        targetKind.textContent = 'Group chat';
    } else {
        const user = currentConversation.data;
        card.style.backgroundImage = user.cardUrl
            ? `linear-gradient(180deg, rgba(15,25,35,0.16), rgba(15,25,35,0.82)), url(${user.cardUrl})`
            : 'linear-gradient(180deg, rgba(255,70,85,0.18), rgba(15,25,35,0.94))';
        targetAvatar.style.backgroundImage = user.avatarUrl ? `url(${user.avatarUrl})` : 'none';
        targetAvatar.textContent = user.avatarUrl ? '' : getInitials(user.username);
        targetName.textContent = user.username;
        targetMeta.textContent = 'Private conversation';
        targetStatus.textContent = user.status || 'Available';
        targetKind.textContent = 'Direct chat';
    }

    showCard(true);
}

function showCard(show) {
    document.getElementById('player-card').classList.toggle('hidden', !show);
    document.getElementById('chat-empty-state').classList.toggle('hidden', show);
}

function getDirectRoomId(firstId, secondId) {
    return [firstId, secondId].sort((a, b) => a - b).join('_');
}

function buildOutgoingMessage(payload) {
    if (!currentConversation) {
        return null;
    }

    return {
        roomId: currentRoomId,
        receiverId: currentConversation.type === 'direct' ? currentConversation.data.id : null,
        text: payload.text || '',
        mediaUrls: payload.mediaUrls || []
    };
}

function sendMessage() {
    const input = document.getElementById('msg-input');
    const text = input.value.trim();

    if (!text || !currentRoomId || !stompClient || !stompClient.connected) {
        return;
    }

    const message = buildOutgoingMessage({ text });
    stompClient.send('/app/chat.sendMessage', {}, JSON.stringify(message));
    input.value = '';
}

async function uploadChatFile() {
    const fileInput = document.getElementById('chat-file-input');
    const file = fileInput.files[0];
    if (!file || !currentRoomId) {
        return;
    }

    try {
        const formData = new FormData();
        formData.append('file', file);
        const url = await fetchText('/api/media/upload', {
            method: 'POST',
            body: formData
        });

        const message = buildOutgoingMessage({ mediaUrls: [url] });
        stompClient.send('/app/chat.sendMessage', {}, JSON.stringify(message));
    } catch (error) {
        alert(error.message || 'Upload failed.');
    } finally {
        fileInput.value = '';
    }
}

async function saveProfile() {
    const button = document.querySelector('.profile-card .btn-val');
    button.innerText = 'Saving...';
    button.disabled = true;

    let avatarUrl = currentUser.avatarUrl;
    let cardUrl = currentUser.cardUrl;

    try {
        if (croppedUploads.avatar) {
            const formData = new FormData();
            formData.append('file', croppedUploads.avatar);
            avatarUrl = await fetchText('/api/media/upload', { method: 'POST', body: formData });
        }

        if (croppedUploads.card) {
            const formData = new FormData();
            formData.append('file', croppedUploads.card);
            cardUrl = await fetchText('/api/media/upload', { method: 'POST', body: formData });
        }

        currentUser = await fetchJson(`/api/users/${currentUser.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                username: document.getElementById('prof-username').value.trim(),
                status: document.getElementById('prof-status').value.trim(),
                email: document.getElementById('prof-email').value.trim(),
                avatarUrl,
                cardUrl
            })
        });

        croppedUploads.avatar = null;
        croppedUploads.card = null;
        renderCurrentUserProfile();

        if (currentConversation?.type === 'direct' && currentConversation.data.id === currentUser.id) {
            currentConversation.data = currentUser;
        }

        alert('Profile updated.');
    } catch (error) {
        alert(error.message || 'Could not save the profile.');
    } finally {
        button.innerText = 'Save profile';
        button.disabled = false;
    }
}

function handleAssetSelection(kind) {
    const input = document.getElementById(kind === 'avatar' ? 'prof-avatar-input' : 'prof-card-input');
    const file = input.files[0];

    if (!file) {
        return;
    }

    if (!file.type.startsWith('image/')) {
        alert('Please choose an image file.');
        input.value = '';
        return;
    }

    openCropModal(file, kind);
}

function openCropModal(file, kind) {
    closeCropModal();

    cropState.kind = kind;
    cropState.objectUrl = URL.createObjectURL(file);

    const cropImage = document.getElementById('crop-image');
    const modal = document.getElementById('crop-modal');
    const title = document.getElementById('crop-modal-title');
    title.textContent = kind === 'avatar' ? 'Crop avatar' : 'Crop background';

    cropImage.src = cropState.objectUrl;
    modal.classList.remove('hidden');

    cropImage.onload = () => {
        cropState.cropper = new Cropper(cropImage, {
            aspectRatio: kind === 'avatar' ? 1 : 3 / 4,
            viewMode: 1,
            dragMode: 'move',
            autoCropArea: 1,
            responsive: true,
            background: false
        });
    };
}

function closeCropModal() {
    if (cropState.cropper) {
        cropState.cropper.destroy();
        cropState.cropper = null;
    }

    if (cropState.objectUrl) {
        URL.revokeObjectURL(cropState.objectUrl);
        cropState.objectUrl = null;
    }

    cropState.kind = null;
    document.getElementById('crop-modal').classList.add('hidden');
}

function confirmCrop() {
    if (!cropState.cropper || !cropState.kind) {
        return;
    }

    const canvas = cropState.cropper.getCroppedCanvas({
        width: cropState.kind === 'avatar' ? 512 : 900,
        height: cropState.kind === 'avatar' ? 512 : 1200,
        imageSmoothingQuality: 'high'
    });

    canvas.toBlob((blob) => {
        if (!blob) {
            alert('Could not process the selected image.');
            return;
        }

        const file = new File([blob], `${cropState.kind}.jpg`, { type: 'image/jpeg' });
        croppedUploads[cropState.kind] = file;
        updatePreviewBox(cropState.kind, URL.createObjectURL(blob));

        const inputId = cropState.kind === 'avatar' ? 'prof-avatar-input' : 'prof-card-input';
        document.getElementById(inputId).value = '';
        closeCropModal();
    }, 'image/jpeg', 0.92);
}

function updatePreviewBox(kind, imageUrl) {
    const preview = document.getElementById(kind === 'avatar' ? 'ava-pre' : 'card-pre');
    preview.style.backgroundImage = imageUrl ? `url(${imageUrl})` : 'none';
    preview.textContent = imageUrl ? '' : kind === 'avatar' ? 'Avatar' : 'Card background';
}

async function createGroup() {
    const name = prompt('Group name');
    if (!name || !name.trim()) {
        return;
    }

    try {
        await fetchJson('/api/users/groups', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: name.trim(), memberIds: [] })
        });
        await loadUserGroups();
    } catch (error) {
        alert(error.message || 'Could not create the group.');
    }
}

async function loadUserGroups() {
    try {
        const groups = await fetchJson(`/api/users/groups/${currentUser.id}`);
        const container = document.getElementById('active-groups');
        activeGroups.clear();
        container.innerHTML = '';

        groups.forEach((group) => {
            activeGroups.set(group.id, group);
            const element = document.createElement('button');
            element.className = 'chat-item chat-list-entry';
            if (currentConversation?.type === 'group' && currentConversation.data.id === group.id) {
                element.classList.add('selected');
            }
            element.innerHTML = `<span class="entry-title">${escapeHtml(group.name)}</span><span class="entry-subtitle">${group.memberIds?.length || 1} members</span>`;
            element.onclick = () => selectChat(group, true);
            container.appendChild(element);
        });
    } catch (error) {
        console.error(error);
    }
}

function renderMsg(message) {
    const area = document.getElementById('message-area');
    if (!area) return;

    const ownMessage = String(message.senderId) === String(currentUser.id);

    const wrapper = document.createElement('div');
    wrapper.style.display = 'flex';
    wrapper.style.flexDirection = 'column';
    wrapper.style.alignItems = ownMessage ? 'flex-end' : 'flex-start';
    wrapper.style.marginBottom = '15px';
    wrapper.style.width = '100%';

    const date = message.timestamp ? new Date(message.timestamp) : new Date();
    const timeStr = date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

    const senderDisplay = message.senderName || (typeof knownUsers !== 'undefined' ? knownUsers.get(message.senderId)?.username : null) || 'AGENT';

    const meta = document.createElement('div');
    meta.style.fontSize = '10px';
    meta.style.color = 'rgba(255, 255, 255, 0.5)';
    meta.style.marginBottom = '4px';
    meta.style.letterSpacing = '1px';
    meta.innerHTML = `<span style="color: var(--val-cyan); font-weight: bold;">${escapeHtml(senderDisplay)}</span> [${timeStr}]`;

    const bubble = document.createElement('div');
    bubble.className = `msg ${ownMessage ? 'my' : 'other'}`;

    const parts = [];
    if (message.text) {
        parts.push(`<div>${escapeHtml(message.text)}</div>`);
    }
    if (message.mediaUrls) {
        message.mediaUrls.forEach((url) => {
            parts.push(`<img class="message-media" src="${url}" alt="Attachment" style="width:100%; max-width:400px; border: 1px solid var(--val-cyan); margin-top:5px; display:block;">`);
        });
    }
    bubble.innerHTML = parts.join('');

    wrapper.appendChild(meta);
    wrapper.appendChild(bubble);
    area.appendChild(wrapper);

    setTimeout(() => {
        area.scrollTop = area.scrollHeight;
    }, 50);
}

function escapeHtml(text) {
    if (!text) return "";
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
    return text.replace(/[&<>"']/g, function(m) { return map[m]; });
}

async function loadHistory() {
    if (!currentRoomId) {
        return;
    }

    try {
        const messages = await fetchJson(`/api/users/messages/${currentRoomId}`);
        const area = document.getElementById('message-area');
        area.innerHTML = '';
        messages.forEach(renderMsg);
    } catch (error) {
        alert(error.message || 'Could not load message history.');
    }
}

async function searchUsers() {
    const query = document.getElementById('user-search').value.trim();
    const results = document.getElementById('search-results');

    if (!query) {
        results.innerHTML = '';
        return;
    }

    try {
        const users = await fetchJson(`/api/users/search?query=${encodeURIComponent(query)}`);
        cacheUsers(users);
        results.innerHTML = '';

        users.forEach((user) => {
            if (String(user.id) === String(currentUser.id)) {
                return;
            }

            const card = document.createElement('button');
            card.className = 'search-card';
            card.type = 'button';
            card.innerHTML = `
                <span class="search-avatar" style="${user.avatarUrl ? `background-image:url(${user.avatarUrl})` : ''}">${user.avatarUrl ? '' : escapeHtml(getInitials(user.username))}</span>
                <strong>${escapeHtml(user.username)}</strong>
                <span>${escapeHtml(user.status || 'Available')}</span>
            `;
            card.onclick = () => {
                selectChat(user);
                showView('chats', document.getElementById('nav-chats'));
            };
            results.appendChild(card);
        });
    } catch (error) {
        console.error(error);
    }
}

function renderSidebar() {
    const container = document.getElementById('active-chats');
    container.innerHTML = '';

    activeChats.forEach((user) => {
        if (String(user.id) === String(currentUser.id)) {
            return;
        }

        const element = document.createElement('button');
        element.className = 'chat-item chat-list-entry';
        if (currentConversation?.type === 'direct' && String(currentConversation.data.id) === String(user.id)) {
            element.classList.add('selected');
        }
        element.innerHTML = `<span class="entry-title">${escapeHtml(user.username)}</span><span class="entry-subtitle">${escapeHtml(user.status || 'Available')}</span>`;
        element.onclick = () => selectChat(user);
        container.appendChild(element);
    });
}

function showView(view, trigger) {
    document.querySelectorAll('.view').forEach((section) => section.classList.remove('active'));
    document.getElementById(`view-${view}`).classList.add('active');

    if (trigger) {
        document.querySelectorAll('.nav-link').forEach((link) => link.classList.remove('active'));
        trigger.classList.add('active');
    }
}

async function logout() {
    try {
        await apiFetch('/api/users/logout', { method: 'POST' }, false);
    } finally {
        renderLoggedOutState();
    }
}

function toggleSidebar() {
    document.getElementById('sidebar').classList.toggle('collapsed');
}

function cacheUsers(users) {
    users.forEach((user) => {
        knownUsers.set(user.id, user);
    });
}

function getInitials(value) {
    if (!value) {
        return '?';
    }

    return value
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0].toUpperCase())
        .join('');
}

function escapeHtml(value) {
    return String(value)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}

async function fetchJson(url, options = {}, handleAuth = true) {
    const response = await apiFetch(url, options, handleAuth);
    return response.json();
}

async function fetchText(url, options = {}, handleAuth = true) {
    const response = await apiFetch(url, options, handleAuth);
    return response.text();
}

async function apiFetch(url, options = {}, handleAuth = true) {
    const response = await fetch(url, {
        credentials: 'same-origin',
        ...options
    });

    if (response.status === 401 && handleAuth) {
        renderLoggedOutState();
        throw new Error('Your session has expired. Please sign in again.');
    }

    if (!response.ok) {
        const message = await extractErrorMessage(response);
        throw new Error(message || `Request failed (${response.status}).`);
    }

    return response;
}

async function extractErrorMessage(response) {
    const text = await response.text();
    if (!text) {
        return '';
    }

    if (text.startsWith('<!DOCTYPE')) {
        return response.status === 403 ? 'Access denied.' : 'Unexpected server response.';
    }

    return text;
}