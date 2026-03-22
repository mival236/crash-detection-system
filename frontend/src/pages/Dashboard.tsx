import React, { useState, useEffect, useCallback } from 'react';
import { Bell, Map, Settings, LogOut, CheckCircle, AlertTriangle, Car, ShieldAlert, Activity, Wifi, WifiOff, Zap } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { useSocket } from '../hooks/useSocket';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:4000';

type Severity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

interface CrashEvent {
    id: string;
    vehicle_id: string;
    latitude: number;
    longitude: number;
    severity: Severity;
    g_force: number;
    timestamp: string;
    handled: boolean;
}

// Auto-fit map to markers
function MapFitter({ events }: { events: CrashEvent[] }) {
    const map = useMap();
    useEffect(() => {
        if (events.length === 0) return;
        const bounds = events.map((e) => [e.latitude, e.longitude] as [number, number]);
        map.fitBounds(bounds, { padding: [40, 40] });
    }, [events, map]);
    return null;
}

const SEVERITY_STYLES: Record<Severity, { text: string; badge: string; border: string; mapColor: string; glow: string }> = {
    CRITICAL: { text: 'text-red-400',    badge: 'bg-red-500/15 text-red-400 border-red-500/30',    border: 'border-l-red-500',    mapColor: '#ef4444', glow: 'shadow-[0_0_20px_rgba(239,68,68,0.3)]' },
    HIGH:     { text: 'text-orange-400', badge: 'bg-orange-500/15 text-orange-400 border-orange-500/30', border: 'border-l-orange-500', mapColor: '#f97316', glow: 'shadow-[0_0_15px_rgba(249,115,22,0.2)]' },
    MEDIUM:   { text: 'text-yellow-400', badge: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30', border: 'border-l-yellow-500', mapColor: '#eab308', glow: '' },
    LOW:      { text: 'text-blue-400',   badge: 'bg-blue-500/15 text-blue-400 border-blue-500/30',   border: 'border-l-blue-500',   mapColor: '#3b82f6', glow: '' },
};

function timeAgo(ts: string) {
    const diff = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
    if (diff < 60) return `${diff}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    return `${Math.floor(diff / 3600)}h ago`;
}

export default function Dashboard() {
    const navigate = useNavigate();
    const { socket, connected } = useSocket();
    const [events, setEvents] = useState<CrashEvent[]>([]);
    const [activeTab, setActiveTab] = useState<'alerts' | 'map'>('alerts');
    const [simulating, setSimulating] = useState(false);
    const [newIds, setNewIds] = useState<Set<string>>(new Set());

    // Load history on mount
    useEffect(() => {
        fetch(`${BACKEND_URL}/api/crashes/recent`)
            .then((r) => r.json())
            .then((res) => {
                if (res.data) setEvents(res.data.map((e: CrashEvent) => ({ ...e, handled: Boolean(e.handled) })));
            })
            .catch(() => {});
    }, []);

    // Live socket events
    useEffect(() => {
        if (!socket) return;
        const onCrash = (e: CrashEvent) => {
            setEvents((prev) => [e, ...prev.slice(0, 49)]);
            setNewIds((s) => new Set([...s, e.id]));
            setTimeout(() => setNewIds((s) => { const n = new Set(s); n.delete(e.id); return n; }), 3000);
        };
        const onResolved = ({ id }: { id: string }) => {
            setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, handled: true } : e)));
        };
        socket.on('new_crash', onCrash);
        socket.on('crash_resolved', onResolved);
        return () => { socket.off('new_crash', onCrash); socket.off('crash_resolved', onResolved); };
    }, [socket]);

    const handleSimulate = useCallback(async () => {
        setSimulating(true);
        try {
            await fetch(`${BACKEND_URL}/api/crashes/simulate`, { method: 'POST', headers: { 'Content-Type': 'application/json' } });
        } catch {}
        setSimulating(false);
    }, []);

    const handleResolve = useCallback(async (id: string) => {
        setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, handled: true } : e)));
        await fetch(`${BACKEND_URL}/api/crashes/${id}/resolve`, { method: 'PATCH' }).catch(() => {});
    }, []);

    const active = events.filter((e) => !e.handled);
    const critical = active.filter((e) => e.severity === 'CRITICAL').length;

    return (
        <div className="min-h-screen bg-[#0a0f1e] flex text-white font-sans overflow-hidden">
            {/* Sidebar */}
            <aside className="w-20 lg:w-64 bg-[#0d1428]/80 backdrop-blur border-r border-slate-800/60 flex flex-col justify-between py-6 transition-all z-20">
                <div>
                    <div className="flex items-center justify-center lg:justify-start lg:px-6 mb-10">
                        <ShieldAlert size={30} className="text-blue-400 drop-shadow-[0_0_10px_rgba(96,165,250,0.8)]" />
                        <span className="ml-3 font-bold text-xl hidden lg:block tracking-wide bg-clip-text text-transparent bg-gradient-to-r from-blue-300 to-blue-500">SafeDrive</span>
                    </div>
                    <nav className="space-y-2 px-3">
                        {[
                            { tab: 'alerts' as const, icon: Bell, label: 'Live Alerts' },
                            { tab: 'map' as const, icon: Map, label: 'Live Map' },
                        ].map(({ tab, icon: Icon, label }) => (
                            <button
                                key={tab}
                                onClick={() => setActiveTab(tab)}
                                className={`w-full flex items-center justify-center lg:justify-start p-3 rounded-xl transition-all ${
                                    activeTab === tab
                                        ? 'bg-blue-500/15 text-blue-400 border border-blue-500/25'
                                        : 'text-slate-500 hover:bg-slate-800/50 hover:text-slate-300'
                                }`}
                            >
                                <Icon size={22} />
                                <span className="ml-3 hidden lg:block font-medium text-sm">{label}</span>
                            </button>
                        ))}
                    </nav>
                </div>

                <div className="px-3 space-y-2">
                    {/* Connection status */}
                    <div className="hidden lg:flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900/60 text-xs">
                        {connected
                            ? <><Wifi size={14} className="text-green-400" /><span className="text-green-400">Backend Live</span></>
                            : <><WifiOff size={14} className="text-red-400" /><span className="text-red-400">Disconnected</span></>
                        }
                    </div>
                    <button className="w-full flex items-center justify-center lg:justify-start p-3 rounded-xl transition-all text-slate-500 hover:bg-slate-800/50 hover:text-slate-300">
                        <Settings size={22} /><span className="ml-3 hidden lg:block font-medium text-sm">Settings</span>
                    </button>
                    <button
                        onClick={() => navigate('/login')}
                        className="w-full flex items-center justify-center lg:justify-start p-3 rounded-xl transition-all text-red-400/70 hover:bg-red-500/10 hover:text-red-400"
                    >
                        <LogOut size={22} /><span className="ml-3 hidden lg:block font-medium text-sm">Logout</span>
                    </button>
                </div>
            </aside>

            {/* Main */}
            <main className="flex-1 flex flex-col h-screen relative overflow-hidden">
                {/* Header */}
                <header className="h-16 bg-[#0d1428]/80 backdrop-blur border-b border-slate-800/60 flex items-center justify-between px-6 z-10 flex-shrink-0">
                    <div>
                        <h1 className="text-lg font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-slate-400">
                            {activeTab === 'alerts' ? '⚡ Command Center' : '🗺️ Geospatial Tracking'}
                        </h1>
                        <p className="text-xs text-slate-500">Real-time IoT Telemetry · {events.length} events loaded</p>
                    </div>

                    <div className="flex items-center gap-3">
                        {/* Live indicator */}
                        <div className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border ${connected ? 'border-green-500/30 bg-green-500/10 text-green-400' : 'border-red-500/30 bg-red-500/10 text-red-400'}`}>
                            <span className={`w-2 h-2 rounded-full ${connected ? 'bg-green-400 animate-pulse' : 'bg-red-400'}`} />
                            {connected ? 'LIVE' : 'OFFLINE'}
                        </div>

                        {/* Simulate */}
                        <button
                            onClick={handleSimulate}
                            disabled={simulating}
                            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-red-600 to-orange-600 hover:from-red-500 hover:to-orange-500 text-white text-xs font-bold transition-all disabled:opacity-50 shadow-[0_0_20px_rgba(220,38,38,0.3)]"
                        >
                            <Zap size={14} />
                            {simulating ? 'Simulating…' : 'Simulate Crash'}
                        </button>
                    </div>
                </header>

                {/* Content */}
                <div className="flex-1 overflow-hidden relative">
                    {/* Ambient glows */}
                    <div className="absolute top-0 left-1/4 w-96 h-96 bg-blue-700/8 rounded-full blur-[120px] pointer-events-none" />
                    <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-red-700/5 rounded-full blur-[120px] pointer-events-none" />

                    {/* ── ALERTS TAB ── */}
                    {activeTab === 'alerts' && (
                        <div className="h-full overflow-y-auto p-6">
                            {/* Stats */}
                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                                {[
                                    { label: 'Active Alerts', value: active.length, icon: Bell, color: 'text-blue-400', bg: 'bg-blue-500/10' },
                                    { label: 'Critical', value: critical, icon: AlertTriangle, color: 'text-red-400', bg: 'bg-red-500/10' },
                                    { label: 'Resolved', value: events.filter((e) => e.handled).length, icon: CheckCircle, color: 'text-green-400', bg: 'bg-green-500/10' },
                                    { label: 'Vehicles', value: new Set(events.map((e) => e.vehicle_id)).size, icon: Car, color: 'text-purple-400', bg: 'bg-purple-500/10' },
                                ].map((s, i) => (
                                    <div key={i} className="bg-[#0d1428]/60 border border-slate-800/60 rounded-2xl p-4 flex items-center gap-4">
                                        <div className={`p-3 rounded-xl ${s.bg} ${s.color}`}><s.icon size={22} /></div>
                                        <div>
                                            <p className="text-xs text-slate-500 font-medium">{s.label}</p>
                                            <h3 className="text-2xl font-bold mt-0.5">{s.value}</h3>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* Event feed */}
                            <div className="space-y-3">
                                <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-2">
                                    <Activity size={16} className="text-blue-400" /> Live Event Feed
                                </h3>
                                {events.length === 0 && (
                                    <div className="bg-[#0d1428]/60 border border-slate-800/40 rounded-2xl p-12 text-center text-slate-600">
                                        <Bell size={40} className="mx-auto mb-3 opacity-30" />
                                        <p>No events yet. Click <strong className="text-slate-400">Simulate Crash</strong> to test.</p>
                                    </div>
                                )}
                                {events.map((event) => {
                                    const s = SEVERITY_STYLES[event.severity];
                                    const isNew = newIds.has(event.id);
                                    return (
                                        <div
                                            key={event.id}
                                            className={`bg-[#0d1428]/60 border-l-4 border border-slate-800/50 rounded-2xl p-4 transition-all ${s.border} ${!event.handled ? s.glow : 'opacity-50'} ${isNew ? 'ring-1 ring-blue-500/40' : ''}`}
                                        >
                                            <div className="flex justify-between items-start gap-4">
                                                <div className="flex items-start gap-4 flex-1 min-w-0">
                                                    <div className={`p-2.5 rounded-xl border flex-shrink-0 ${s.badge}`}>
                                                        <AlertTriangle size={18} />
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex flex-wrap items-center gap-2 mb-1">
                                                            <span className="font-bold text-sm text-white">{event.vehicle_id}</span>
                                                            <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${s.badge}`}>{event.severity}</span>
                                                            {isNew && <span className="text-[10px] bg-blue-500/20 text-blue-400 border border-blue-500/30 px-2 py-0.5 rounded-md font-bold animate-pulse">NEW</span>}
                                                            {event.handled && <span className="text-[10px] bg-slate-700/50 text-slate-400 px-2 py-0.5 rounded-md">RESOLVED</span>}
                                                        </div>
                                                        <div className="flex flex-wrap gap-3 text-xs text-slate-500">
                                                            <span>📍 {event.latitude.toFixed(4)}, {event.longitude.toFixed(4)}</span>
                                                            <span>💥 {event.g_force?.toFixed(1) ?? '—'} m/s²</span>
                                                            <span>🕐 {timeAgo(event.timestamp)}</span>
                                                        </div>
                                                    </div>
                                                </div>
                                                {!event.handled && (
                                                    <button
                                                        onClick={() => handleResolve(event.id)}
                                                        className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700 rounded-lg text-xs font-medium text-slate-300 hover:text-white transition-colors"
                                                    >
                                                        <CheckCircle size={13} className="text-green-400" /> Resolve
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* ── MAP TAB ── */}
                    {activeTab === 'map' && (
                        <div className="h-full w-full relative">
                            <MapContainer
                                center={[10.8505, 76.2711]}
                                zoom={7}
                                style={{ height: '100%', width: '100%', background: '#0a0f1e' }}
                                className="z-0"
                            >
                                <TileLayer
                                    url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
                                    attribution='&copy; <a href="https://carto.com/">CARTO</a>'
                                />
                                {events.map((e) => {
                                    const s = SEVERITY_STYLES[e.severity];
                                    return (
                                        <CircleMarker
                                            key={e.id}
                                            center={[e.latitude, e.longitude]}
                                            radius={e.severity === 'CRITICAL' ? 12 : e.severity === 'HIGH' ? 9 : 7}
                                            pathOptions={{
                                                fillColor: s.mapColor,
                                                color: s.mapColor,
                                                fillOpacity: e.handled ? 0.3 : 0.75,
                                                weight: 2,
                                            }}
                                        >
                                            <Popup className="crash-popup">
                                                <div style={{ background: '#0d1428', color: '#fff', padding: '10px', borderRadius: '8px', fontSize: '13px', minWidth: '180px' }}>
                                                    <div style={{ fontWeight: 700, marginBottom: 4 }}>🚗 {e.vehicle_id}</div>
                                                    <div style={{ color: s.mapColor, fontWeight: 600, marginBottom: 4 }}>{e.severity}</div>
                                                    <div style={{ color: '#94a3b8', fontSize: 11 }}>💥 {e.g_force?.toFixed(1)} m/s²</div>
                                                    <div style={{ color: '#94a3b8', fontSize: 11 }}>📍 {e.latitude.toFixed(4)}, {e.longitude.toFixed(4)}</div>
                                                    <div style={{ color: '#64748b', fontSize: 10, marginTop: 4 }}>{new Date(e.timestamp).toLocaleString()}</div>
                                                    {e.handled && <div style={{ color: '#22c55e', fontSize: 11, marginTop: 4 }}>✓ Resolved</div>}
                                                </div>
                                            </Popup>
                                        </CircleMarker>
                                    );
                                })}
                                {events.length > 0 && <MapFitter events={events} />}
                            </MapContainer>

                            {/* Map legend */}
                            <div className="absolute top-4 right-4 z-[1000] bg-[#0d1428]/90 backdrop-blur border border-slate-700/60 rounded-xl p-4 text-xs space-y-2">
                                <p className="font-semibold text-slate-300 mb-2">Severity Legend</p>
                                {(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as Severity[]).map((s) => (
                                    <div key={s} className="flex items-center gap-2">
                                        <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: SEVERITY_STYLES[s].mapColor }} />
                                        <span className="text-slate-400">{s}</span>
                                    </div>
                                ))}
                            </div>

                            {/* Map simulate button */}
                            <div className="absolute bottom-6 right-4 z-[1000]">
                                <button
                                    onClick={handleSimulate}
                                    disabled={simulating}
                                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-orange-600 hover:from-red-500 hover:to-orange-500 text-white text-sm font-bold shadow-lg transition-all disabled:opacity-50"
                                >
                                    <Zap size={16} />
                                    {simulating ? 'Simulating…' : 'Simulate Crash'}
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
}
