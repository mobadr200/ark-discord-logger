const http = require("http");
const { Rcon } = require("rcon-client");

const RCON_HOST = process.env.RCON_HOST || "46.251.242.104";
const RCON_PORT = Number(process.env.RCON_PORT || 14492);
const RCON_PASSWORD = process.env.RCON_PASSWORD;
const WEBHOOK_URL = process.env.WEBHOOK_URL;
const PORT = Number(process.env.PORT || 3000);

const MAP_NAME = "Fjordur";
const MAX_PLAYERS = 16;
const POLL_INTERVAL_MS = 15_000;
const RCON_TIMEOUT_MS = 5_000;

if (!RCON_PASSWORD || !WEBHOOK_URL) {
  console.error(
    "[Config Error] Missing required environment variables: RCON_PASSWORD and/or WEBHOOK_URL."
  );
  process.exit(1);
}

let knownPlayers = new Map(); // Map<playerId, playerName>
let isFirstRun = true;
let isPolling = false;
let lastRawResponse = null;

function parsePlayers(rawResponse) {
  const players = new Map();
  if (!rawResponse || rawResponse.includes("No Players Connected")) {
    return players;
  }

  const lines = rawResponse.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    // يدعم SteamID64 الرقمي ومعرّفات EOS (أرقام وحروف)
    const match = trimmed.match(/^\d+\.\s+(.+?),\s*([^\s,]+)$/);
    if (match) {
      const playerName = match[1].trim();
      const playerId = match[2].trim();
      players.set(playerId, playerName);
    }
  }

  return players;
}

async function closeRconSafely(rcon) {
  if (!rcon) return;
  try {
    await Promise.race([
      rcon.end(),
      new Promise((resolve) => setTimeout(resolve, 2_000)),
    ]);
  } catch (_) {
    // تجاهل أخطاء الإغلاق إذا انقطع الاتصال مسبقاً
  } finally {
    try {
      if (rcon.socket && !rcon.socket.destroyed) {
        rcon.socket.destroy();
      }
    } catch (_) {}
  }
}

async function sendDiscordEmbed({ title, description, color, onlineCount }) {
  const payload = {
    embeds: [
      {
        title,
        description,
        color,
        timestamp: new Date().toISOString(),
        footer: {
          text: `ARK: ${MAP_NAME} | Online: ${onlineCount}/${MAX_PLAYERS}`,
        },
      },
    ],
  };

  try {
    const response = await fetch(WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5_000),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      console.error(
        `[Discord Webhook Error] HTTP ${response.status}: ${errorText}`
      );
    }
  } catch (err) {
    console.error("[Discord Webhook Error]", err.message || err);
  }
}

async function pollPlayers() {
  if (isPolling) return;
  isPolling = true;

  let rcon = null;
  try {
    rcon = new Rcon({
      host: RCON_HOST,
      port: RCON_PORT,
      password: RCON_PASSWORD,
      timeout: RCON_TIMEOUT_MS,
    });

    // منع توقف البرنامج عند حدوث خطأ مفاجئ في اتصال السوكت
    rcon.on("error", (err) => {
      console.error("[RCON Socket Error]", err.message || err);
    });

    await rcon.connect();
    const response = await rcon.send("ListPlayers");
    const cleanedRaw = (response || "").trim();

    // طباعة الرد الخام فقط عند تغيّره لتسهيل المتابعة بدون Spam
    if (cleanedRaw !== lastRawResponse) {
      lastRawResponse = cleanedRaw;
      console.log("[RCON Raw]", JSON.stringify(cleanedRaw));
    }

    const currentPlayers = parsePlayers(response);
    const onlineCount = currentPlayers.size;

    if (isFirstRun) {
      knownPlayers = currentPlayers;
      isFirstRun = false;
      console.log(
        `[Init] Saved initial snapshot (${onlineCount}/${MAX_PLAYERS} online).`
      );
      return;
    }

    // إشعار دخول اللاعبين الجدد
    for (const [playerId, playerName] of currentPlayers.entries()) {
      if (!knownPlayers.has(playerId)) {
        console.log(
          `[Join] ${playerName} (${playerId}) | Online: ${onlineCount}/${MAX_PLAYERS}`
        );
        await sendDiscordEmbed({
          title: "🟢 لاعب دخل السيرفر",
          description: `**${playerName}** دخل عالم **${MAP_NAME}**`,
          color: 0x2ecc71,
          onlineCount,
        });
      }
    }

    // إشعار خروج اللاعبين المغادرين
    for (const [playerId, playerName] of knownPlayers.entries()) {
      if (!currentPlayers.has(playerId)) {
        console.log(
          `[Leave] ${playerName} (${playerId}) | Online: ${onlineCount}/${MAX_PLAYERS}`
        );
        await sendDiscordEmbed({
          title: "🔴 لاعب خرج من السيرفر",
          description: `**${playerName}** خرج من السيرفر`,
          color: 0xe74c3c,
          onlineCount,
        });
      }
    }

    knownPlayers = currentPlayers;
  } catch (err) {
    console.error("[RCON Poll Error]", err.message || err);
  } finally {
    await closeRconSafely(rcon);
    isPolling = false;
  }
}

const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
  res.end(`ARK Logger Running | Online: ${knownPlayers.size}/${MAX_PLAYERS}`);
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`[HTTP] Server listening on port ${PORT}`);
  console.log(
    `[RCON] Monitoring ${RCON_HOST}:${RCON_PORT} (${MAP_NAME}) every ${POLL_INTERVAL_MS / 1000}s`
  );

  pollPlayers();
  setInterval(pollPlayers, POLL_INTERVAL_MS);
});
