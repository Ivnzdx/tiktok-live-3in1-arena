const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const tiktokPkg = require('tiktok-live-connector');

const TikTokClient =
    tiktokPkg.TikTokLiveConnection ||
    tiktokPkg.WebcastPushConnection ||
    tiktokPkg.default;

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static('public'));

// Ganti dengan username TikTok kamu (tanpa @) saat mau terhubung ke Live sungguhan
const TIKTOK_USERNAME = 'username_kamu';

const MODES = ['TUG_OF_WAR', 'RACE', 'BOUNTY_HUNT'];

let state = {
    modeIndex: 0,
    mode: MODES[0],
    autoRotate: true,
    round: 1,
    isRoundOver: false,
    userTeams: {},     // { uniqueId: 1 | 2 | 3 }
    leaderboard: {},   // { uniqueId: { nickname, avatar, score } }

    // Mode 1: Tug of War (0 = Merah menang, 100 = Biru menang)
    tugPos: 50,

    // Mode 2: Race (progress 0 - 100 untuk 3 pembalap)
    racers: [0, 0, 0],

    // Mode 3: Target Liar + Bom Acak
    hp: 4000,
    maxHp: 4000,
    bonusTarget: null // { id, x, y, hp, maxHp, isBomb, expiresAt }
};

let bonusSpawner = null;

function clearBonusSpawner() {
    if (bonusSpawner) {
        clearInterval(bonusSpawner);
        bonusSpawner = null;
    }
}

function setupModeData() {
    clearBonusSpawner();
    state.isRoundOver = false;
    state.leaderboard = {};
    state.tugPos = 50;
    state.racers = [0, 0, 0];
    state.maxHp = 4000 + (state.round - 1) * 1000;
    state.hp = state.maxHp;
    state.bonusTarget = null;

    if (state.mode === 'BOUNTY_HUNT') {
        bonusSpawner = setInterval(() => {
            if (state.isRoundOver || state.mode !== 'BOUNTY_HUNT') return;
            if (!state.bonusTarget) {
                const isBomb = Math.random() < 0.35;
                state.bonusTarget = {
                    id: Date.now(),
                    x: 0.2 + Math.random() * 0.6,
                    y: 0.32 + Math.random() * 0.35,
                    hp: isBomb ? 300 : 500,
                    maxHp: isBomb ? 300 : 500,
                    isBomb
                };
                io.emit('stateSync', state);

                setTimeout(() => {
                    if (state.bonusTarget && !state.isRoundOver) {
                        state.bonusTarget = null;
                        io.emit('stateSync', state);
                    }
                }, 7000);
            }
        }, 10000);
    }
}

function nextRound(forceMode = null) {
    if (forceMode && MODES.includes(forceMode)) {
        state.modeIndex = MODES.indexOf(forceMode);
    } else if (state.autoRotate) {
        state.modeIndex = (state.modeIndex + 1) % MODES.length;
    }
    state.mode = MODES[state.modeIndex];
    state.round += 1;
    setupModeData();
    io.emit('roundStart', state);
}

function assignTeamFromText(userId, text) {
    const clean = (text || '').trim().toUpperCase();
    if (['1', 'MERAH', 'RED', 'KIRI', 'A'].includes(clean)) {
        state.userTeams[userId] = 1;
        return 1;
    }
    if (['2', 'BIRU', 'BLUE', 'KANAN', 'B'].includes(clean)) {
        state.userTeams[userId] = 2;
        return 2;
    }
    if (['3', 'HIJAU', 'GREEN', 'C'].includes(clean)) {
        state.userTeams[userId] = 3;
        return 3;
    }
    return null;
}

function getUserTeam(userId) {
    if (!state.userTeams[userId]) {
        const maxTeams = state.mode === 'RACE' ? 3 : 2;
        state.userTeams[userId] = Math.floor(Math.random() * maxTeams) + 1;
    }
    if (state.mode !== 'RACE' && state.userTeams[userId] === 3) {
        state.userTeams[userId] = (Math.random() < 0.5) ? 1 : 2;
    }
    return state.userTeams[userId];
}

function addScore(user, pts) {
    if (!state.leaderboard[user.uniqueId]) {
        state.leaderboard[user.uniqueId] = {
            nickname: user.nickname || user.uniqueId,
            avatar: user.avatar || '',
            score: 0
        };
    }
    state.leaderboard[user.uniqueId].score += pts;
}

function finishRound(winnerTitle, winnerSub, mvpUser) {
    if (state.isRoundOver) return;
    state.isRoundOver = true;
    clearBonusSpawner();

    const top3 = Object.values(state.leaderboard)
        .sort((a, b) => b.score - a.score)
        .slice(0, 3);

    io.emit('roundWin', {
        winnerTitle,
        winnerSub,
        mvpUser,
        top3
    });

    setTimeout(() => nextRound(), 6500);
}

function processAction(user, power, type, chatText = '') {
    if (state.isRoundOver) return;

    if (type === 'chat') {
        assignTeamFromText(user.uniqueId, chatText);
    }

    const team = getUserTeam(user.uniqueId);
    addScore(user, power);

    let extraInfo = { team };

    // === LOGIKA MODE 1: ADU KUBU (TUG OF WAR) ===
    if (state.mode === 'TUG_OF_WAR') {
        const delta = (power / 80); // dorongan persentase
        if (team === 1) {
            state.tugPos = Math.max(0, state.tugPos - delta);
        } else {
            state.tugPos = Math.min(100, state.tugPos + delta);
        }

        io.emit('actionEvent', { user, power, type, extraInfo, state });

        if (state.tugPos <= 0) {
            finishRound('TIM MERAH MENANG!', `Dorongan akhir oleh ${user.nickname}`, user);
        } else if (state.tugPos >= 100) {
            finishRound('TIM BIRU MENANG!', `Dorongan akhir oleh ${user.nickname}`, user);
        }
        return;
    }

    // === LOGIKA MODE 2: BALAPAN 3 JALUR (RACE) ===
    if (state.mode === 'RACE') {
        const idx = team - 1;
        const boost = (power / 75);
        state.racers[idx] = Math.min(100, state.racers[idx] + boost);

        io.emit('actionEvent', { user, power, type, extraInfo, state });

        if (state.racers[idx] >= 100) {
            const laneNames = ['PEMBALAP #1 (MERAH)', 'PEMBALAP #2 (CYAN)', 'PEMBALAP #3 (KUNING)'];
            finishRound(`${laneNames[idx]} JUARA!`, `Didorong finis oleh ${user.nickname}`, user);
        }
        return;
    }

    // === LOGIKA MODE 3: TARGET LIAR + BOM KEJUTAN ===
    if (state.mode === 'BOUNTY_HUNT') {
        let bonusTriggered = null;

        if (state.bonusTarget) {
            state.bonusTarget.hp -= power;
            if (state.bonusTarget.hp <= 0) {
                const wasBomb = state.bonusTarget.isBomb;
                state.bonusTarget = null;
                const bonusDmg = wasBomb ? 900 : 500;
                state.hp = Math.max(0, state.hp - bonusDmg);
                addScore(user, bonusDmg);
                bonusTriggered = wasBomb ? 'BOMB_BLAST' : 'GOLD_CRIT';
            }
        }

        state.hp = Math.max(0, state.hp - power);
        extraInfo.bonusTriggered = bonusTriggered;

        io.emit('actionEvent', { user, power, type, extraInfo, state });

        if (state.hp <= 0) {
            finishRound('TARGET HANCUR!', `Last Hit oleh ${user.nickname}`, user);
        }
    }
}

setupModeData();

if (typeof TikTokClient === 'function' && TIKTOK_USERNAME !== 'username_kamu') {
    const tiktok = new TikTokClient(TIKTOK_USERNAME);

    tiktok.connect().then(() => {
        console.log(`Terhubung ke Live @${TIKTOK_USERNAME}`);
    }).catch(() => {
        console.log('Belum terhubung ke TikTok Live (Mode Simulasi aktif).');
    });

    tiktok.on('like', data => {
        const count = data.likeCount || 1;
        processAction(
            { uniqueId: data.uniqueId, nickname: data.nickname, avatar: data.profilePictureUrl || '' },
            count * 15,
            'like'
        );
    });

    tiktok.on('chat', data => {
        processAction(
            { uniqueId: data.uniqueId, nickname: data.nickname, avatar: data.profilePictureUrl || '' },
            35,
            'chat',
            data.comment
        );
    });

    tiktok.on('gift', data => {
        if (data.giftType === 1 && !data.repeatEnd) return;
        const coins = (data.diamondCount || 1) * (data.repeatCount || 1);
        processAction(
            { uniqueId: data.uniqueId, nickname: data.nickname, avatar: data.profilePictureUrl || '' },
            coins * 300,
            'gift'
        );
    });
} else {
    console.log('Mode Simulasi 3-in-1 Aktif: buka http://localhost:3000');
}

io.on('connection', socket => {
    socket.emit('init', state);

    socket.on('switchMode', ({ mode }) => {
        if (MODES.includes(mode)) {
            state.modeIndex = MODES.indexOf(mode);
            state.mode = mode;
            setupModeData();
            io.emit('roundStart', state);
        }
    });

    socket.on('toggleAutoRotate', () => {
        state.autoRotate = !state.autoRotate;
        io.emit('stateSync', state);
    });

    socket.on('simulate', ({ type, teamChoice }) => {
        const pool = [
            { id: 'u1', name: 'Rizky_99', team: 1 },
            { id: 'u2', name: 'Nabila.id', team: 2 },
            { id: 'u3', name: 'Dimas_Pro', team: 3 },
            { id: 'u4', name: 'Siska_Putri', team: 1 },
            { id: 'u5', name: 'Arif_Bola', team: 2 }
        ];
        const chosen = teamChoice
            ? pool.find(p => p.team === teamChoice) || pool[0]
            : pool[Math.floor(Math.random() * pool.length)];

        state.userTeams[chosen.id] = chosen.team;
        const user = {
            uniqueId: chosen.id,
            nickname: chosen.name,
            avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${chosen.name}`
        };

        if (type === 'like') processAction(user, 120, 'like');
        if (type === 'gift') processAction(user, 900, 'gift');
    });
});

server.listen(3000, () => {
    console.log('Server 3-in-1 berjalan di http://localhost:3000');
});