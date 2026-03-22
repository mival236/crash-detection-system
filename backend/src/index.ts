import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import mqtt from 'mqtt';
import initSqlJs, { Database } from 'sql.js';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, { cors: { origin: '*' } });

app.use(cors());
app.use(express.json());

// ─── DB (in-memory sql.js — no native build needed) ───
let db: Database;

async function initDB() {
    const SQL = await initSqlJs();
    db = new SQL.Database();
    db.run(`
        CREATE TABLE IF NOT EXISTS crash_events (
            id          TEXT PRIMARY KEY,
            vehicle_id  TEXT NOT NULL,
            latitude    REAL NOT NULL,
            longitude   REAL NOT NULL,
            severity    TEXT NOT NULL,
            g_force     REAL DEFAULT 0,
            timestamp   TEXT NOT NULL,
            handled     INTEGER DEFAULT 0
        );
    `);
    console.log('[DB] SQLite (sql.js) initialized in-memory.');
}

function genId() {
    return Math.random().toString(36).substring(2, 11);
}

function severityFromGForce(gf: number): string {
    if (gf > 70) return 'CRITICAL';
    if (gf > 40) return 'HIGH';
    if (gf > 20) return 'MEDIUM';
    return 'LOW';
}

function insertCrash(event: Record<string, unknown>) {
    db.run(
        `INSERT INTO crash_events (id, vehicle_id, latitude, longitude, severity, g_force, timestamp, handled)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0)`,
        [event.id, event.vehicle_id, event.latitude, event.longitude, event.severity, event.g_force, event.timestamp]
    );
}

function getRecentCrashes() {
    const res = db.exec(`SELECT * FROM crash_events ORDER BY timestamp DESC LIMIT 50`);
    if (!res.length) return [];
    const { columns, values } = res[0];
    return values.map((row) =>
        Object.fromEntries(columns.map((col, i) => [col, row[i]]))
    );
}

function buildEvent(vehicleId: string, latitude: number, longitude: number, gForce: number) {
    return {
        id: genId(),
        vehicle_id: vehicleId,
        latitude,
        longitude,
        severity: severityFromGForce(gForce),
        g_force: gForce,
        timestamp: new Date().toISOString(),
        handled: false,
    };
}

// ─── MQTT ─────────────────────────────────────────────
const MQTT_BROKER = process.env.MQTT_BROKER_URL || 'mqtt://broker.hivemq.com';
const mqttClient = mqtt.connect(MQTT_BROKER);

const CrashPayloadSchema = z.object({
    vehicle_id: z.string(),
    crash: z.boolean(),
    latitude: z.number(),
    longitude: z.number(),
    g_force: z.number().optional(),
});

mqttClient.on('connect', () => {
    console.log('[MQTT] Connected to', MQTT_BROKER);
    mqttClient.subscribe('vehicle/+/crash', (err) => {
        if (!err) console.log('[MQTT] Subscribed to vehicle/+/crash');
    });
});

mqttClient.on('message', (topic, message) => {
    try {
        const parts = topic.split('/');
        if (parts.length !== 3 || parts[2] !== 'crash') return;

        const data = CrashPayloadSchema.parse(JSON.parse(message.toString()));
        if (!data.crash) return;

        const gForce = data.g_force ?? Math.random() * 60 + 10;
        const event = buildEvent(data.vehicle_id, data.latitude, data.longitude, gForce);

        console.log(`[ALERT] ${event.vehicle_id} — ${event.severity} (${gForce.toFixed(1)} m/s²)`);
        insertCrash(event);
        io.emit('new_crash', event);
    } catch (err) {
        console.error('[MQTT] Error:', err);
    }
});

// ─── REST ─────────────────────────────────────────────
app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', mqttConnected: mqttClient.connected, ts: new Date() });
});

app.get('/api/crashes/recent', (_req, res) => {
    try {
        res.json({ status: 'success', data: getRecentCrashes() });
    } catch {
        res.status(500).json({ error: 'DB error' });
    }
});

app.post('/api/crashes/simulate', (req, res) => {
    const ids = ['KL01AB1234', 'MH04XY9876', 'TN07ZA5522', 'KA03CD9901'];
    const vehicleId = req.body?.vehicle_id ?? ids[Math.floor(Math.random() * ids.length)];
    const latitude  = req.body?.latitude  ?? (8.5241  + (Math.random() - 0.5) * 0.3);
    const longitude = req.body?.longitude ?? (76.9366 + (Math.random() - 0.5) * 0.3);
    const gForce    = req.body?.g_force   ?? parseFloat((Math.random() * 90 + 10).toFixed(1));

    const event = buildEvent(vehicleId, latitude, longitude, gForce);
    insertCrash(event);
    io.emit('new_crash', event);

    console.log(`[SIMULATE] ${event.vehicle_id} — ${event.severity}`);
    res.json({ status: 'ok', event });
});

app.patch('/api/crashes/:id/resolve', (req, res) => {
    db.run('UPDATE crash_events SET handled = 1 WHERE id = ?', [req.params.id]);
    io.emit('crash_resolved', { id: req.params.id });
    res.json({ status: 'ok' });
});

// ─── Start ────────────────────────────────────────────
const PORT = parseInt(process.env.PORT || '4000', 10);

initDB().then(() => {
    httpServer.listen(PORT, () => {
        console.log(`[SERVER] Running on http://localhost:${PORT}`);
    });
});
