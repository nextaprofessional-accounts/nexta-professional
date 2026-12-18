import React, { useEffect, useMemo, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  Compass,
  MapPin,
  Navigation,
  Pencil,
  RefreshCw,
  Trash2,
  Users,
} from 'lucide-react';
import { ClientSite, DutyLog, StaffMember } from '../types';
import { EditDutyLogInput, NewDutyLogInput } from '../hooks/useNextaWorkspace';
import { verifyGeofence } from '../utils/calculations';
import { todayIsoDate } from '../utils/seedDetection';
import {
  DateRangeFilter,
  DEFAULT_DATE_RANGE_FILTER,
  isDateInRange,
  matchesSearch,
} from '../utils/filters';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { EditDutyLogModal } from './EditEntryModals';
import { ModuleFilterBar } from './ModuleFilterBar';
import { StaffAvatar } from './StaffAvatar';
import { useTheme } from '../context/ThemeContext';

interface GpsTrackingViewProps {
  staff: StaffMember[];
  clients: ClientSite[];
  dutyLogs: DutyLog[];
  onLogGpsShift: (input: NewDutyLogInput) => Promise<void>;
  onReallocateStaffSite: (
    staffId: string,
    newClientId: string,
    status: StaffMember['status']
  ) => Promise<void>;
  onEditDutyLog: (logId: string, input: EditDutyLogInput) => Promise<void>;
  onDeleteDutyLog: (logId: string) => Promise<void>;
}

type DispatchTab = 'roster' | 'checkin' | 'reallocate';

const MAPS_API_KEY =
  (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

function MapCameraController({
  target,
}: {
  target: { lat: number; lng: number } | null;
}) {
  const map = useMap();
  useEffect(() => {
    if (map && target) {
      map.panTo(target);
    }
  }, [map, target]);
  return null;
}

export function GpsTrackingView({
  staff,
  clients,
  dutyLogs,
  onLogGpsShift,
  onReallocateStaffSite,
  onEditDutyLog,
  onDeleteDutyLog,
}: GpsTrackingViewProps) {
  const { theme, isDark } = useTheme();
  const [dispatchTab, setDispatchTab] = useState<DispatchTab>('roster');
  const [selectedPinId, setSelectedPinId] = useState<string | null>(
    clients[0]?.id || null
  );
  const [ledgerStaffFilter, setLedgerStaffFilter] = useState<string>('all');
  const [ledgerClientFilter, setLedgerClientFilter] = useState<string>('all');
  const [filter, setFilter] = useState<DateRangeFilter>(
    DEFAULT_DATE_RANGE_FILTER
  );
  const [editingLog, setEditingLog] = useState<DutyLog | null>(null);
  const [deletingLog, setDeletingLog] = useState<DutyLog | null>(null);
  const [geoStatus, setGeoStatus] = useState<string>('');
  const [formError, setFormError] = useState<string>('');

  // Check-in form state
  const [checkInStaffId, setCheckInStaffId] = useState(staff[0]?.id || '');
  const [checkInClientId, setCheckInClientId] = useState(
    clients[0]?.id || ''
  );
  const [workDate, setWorkDate] = useState(() => todayIsoDate());
  const [checkInTime, setCheckInTime] = useState('09:30');
  const [checkOutTime, setCheckOutTime] = useState('17:30');
  const [hoursWorked, setHoursWorked] = useState('8.0');
  const [latInput, setLatInput] = useState(
    String(clients[0]?.lat ?? 19.076)
  );
  const [lngInput, setLngInput] = useState(
    String(clients[0]?.lng ?? 72.8777)
  );
  const [notes, setNotes] = useState('');

  // Reallocation state
  const [reallocStaffId, setReallocStaffId] = useState(staff[0]?.id || '');
  const [reallocClientId, setReallocClientId] = useState(clients[0]?.id || '');
  const [reallocStatus, setReallocStatus] =
    useState<StaffMember['status']>('on-site');

  useEffect(() => {
    if (staff.length > 0) {
      if (!checkInStaffId || !staff.some((s) => s.id === checkInStaffId)) {
        setCheckInStaffId(staff[0].id);
      }
      if (!reallocStaffId || !staff.some((s) => s.id === reallocStaffId)) {
        setReallocStaffId(staff[0].id);
      }
    }
  }, [staff, checkInStaffId, reallocStaffId]);

  useEffect(() => {
    if (clients.length > 0) {
      if (!checkInClientId || !clients.some((c) => c.id === checkInClientId)) {
        setCheckInClientId(clients[0].id);
        setLatInput(String(clients[0].lat));
        setLngInput(String(clients[0].lng));
      }
      if (!reallocClientId || !clients.some((c) => c.id === reallocClientId)) {
        setReallocClientId(clients[0].id);
      }
      if (!selectedPinId) {
        setSelectedPinId(clients[0].id);
      }
    }
  }, [clients, checkInClientId, reallocClientId, selectedPinId]);

  const clientById = useMemo(() => {
    const record: Record<string, ClientSite> = {};
    for (const c of clients) record[c.id] = c;
    return record;
  }, [clients]);

  const selectedClient = selectedPinId ? clientById[selectedPinId] : null;
  const selectedStaff = selectedPinId
    ? staff.find((s) => s.id === selectedPinId) || null
    : null;

  const filteredDutyLogs = useMemo(() => {
    return dutyLogs.filter((l) => {
      if (ledgerStaffFilter !== 'all' && l.staffId !== ledgerStaffFilter) {
        return false;
      }
      if (ledgerClientFilter !== 'all' && l.clientId !== ledgerClientFilter) {
        return false;
      }
      if (!isDateInRange(l.workDate, filter.fromDate, filter.toDate)) {
        return false;
      }
      return matchesSearch(filter.search, [
        l.staffName,
        l.clientName,
        l.notes,
        l.workDate,
        l.geofenceVerified ? 'inside geofence verified' : 'off-site flagged',
      ]);
    });
  }, [dutyLogs, ledgerStaffFilter, ledgerClientFilter, filter]);

  const verifiedLogsCount = filteredDutyLogs.filter(
    (l) => l.geofenceVerified
  ).length;
  const onSiteCount = staff.filter((s) => s.status === 'on-site').length;
  const inTransitCount = staff.filter((s) => s.status === 'in-transit').length;
  const totalLoggedHours = filteredDutyLogs.reduce(
    (s, l) => s + l.hoursWorked,
    0
  );

  const handleSelectClientForCheckIn = (clientId: string) => {
    setCheckInClientId(clientId);
    const site = clientById[clientId];
    if (site) {
      setLatInput((site.lat + 0.0002).toFixed(6));
      setLngInput((site.lng - 0.0001).toFixed(6));
    }
  };

  const handleCaptureBrowserGps = () => {
    if (!('geolocation' in navigator)) {
      setGeoStatus('Browser GPS unavailable; using selected site coordinates.');
      return;
    }
    setGeoStatus('Acquiring GPS fix...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatInput(pos.coords.latitude.toFixed(6));
        setLngInput(pos.coords.longitude.toFixed(6));
        setGeoStatus(
          `GPS acquired (±${Math.round(pos.coords.accuracy)}m accuracy)`
        );
      },
      () => {
        const site = clientById[checkInClientId];
        if (site) {
          setLatInput((site.lat + 0.0002).toFixed(6));
          setLngInput((site.lng + 0.0001).toFixed(6));
        }
        setGeoStatus(
          'Location permission declined; populated selected client site coordinates.'
        );
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const liveGeofencePreview = useMemo(() => {
    const site = clientById[checkInClientId];
    const lat = Number(latInput);
    const lng = Number(lngInput);
    if (!site || Number.isNaN(lat) || Number.isNaN(lng)) return null;
    return verifyGeofence(lat, lng, site);
  }, [checkInClientId, latInput, lngInput, clientById]);

  const handleSubmitCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const hrs = Number(hoursWorked);
    const lat = Number(latInput);
    const lng = Number(lngInput);
    if (!checkInStaffId || !checkInClientId) {
      setFormError('Select both a staff member and a client site.');
      return;
    }
    if (Number.isNaN(hrs) || hrs <= 0 || hrs > 24) {
      setFormError('Hours worked must be between 0.25 and 24.');
      return;
    }
    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      setFormError('Valid GPS latitude and longitude are required.');
      return;
    }

    await onLogGpsShift({
      staffId: checkInStaffId,
      clientId: checkInClientId,
      workDate,
      checkInTime,
      checkOutTime,
      hoursWorked: hrs,
      lat,
      lng,
      notes: notes.trim() || 'On-site accounting & client review shift',
    });
    setNotes('');
    setGeoStatus('GPS shift recorded and synced to payroll ledger.');
  };

  const handleSubmitReallocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reallocStaffId || !reallocClientId) return;
    await onReallocateStaffSite(reallocStaffId, reallocClientId, reallocStatus);
    setSelectedPinId(reallocStaffId);
  };

  const schematicBounds = useMemo(() => {
    const lats = [
      ...clients.map((c) => c.lat),
      ...staff.map((s) => s.currentLat),
    ];
    const lngs = [
      ...clients.map((c) => c.lng),
      ...staff.map((s) => s.currentLng),
    ];
    if (lats.length === 0 || lngs.length === 0) {
      return {
        minLat: 19.051,
        maxLat: 19.101,
        minLng: 72.8527,
        maxLng: 72.9027,
      };
    }
    const minLat = Math.min(...lats) - 0.025;
    const maxLat = Math.max(...lats) + 0.025;
    const minLng = Math.min(...lngs) - 0.025;
    const maxLng = Math.max(...lngs) + 0.025;
    return { minLat, maxLat, minLng, maxLng };
  }, [clients, staff]);

  const projectCoord = (lat: number, lng: number) => {
    const xPct =
      ((lng - schematicBounds.minLng) /
        Math.max(0.001, schematicBounds.maxLng - schematicBounds.minLng)) *
        82 +
      9;
    const yPct =
      (1 -
        (lat - schematicBounds.minLat) /
          Math.max(0.001, schematicBounds.maxLat - schematicBounds.minLat)) *
        76 +
      12;
    return { xPct, yPct };
  };

  const statusTone = (status: StaffMember['status']) => {
    if (status === 'on-site') return { label: 'On-Site', cls: 'text-emerald-700 dark:text-emerald-400' };
    if (status === 'in-transit')
      return { label: 'In Transit', cls: 'text-amber-700 dark:text-amber-400' };
    if (status === 'remote') return { label: 'Remote', cls: 'text-blue-700 dark:text-blue-300' };
    return { label: 'Off-Duty', cls: 'text-slate-500 dark:text-slate-400' };
  };

  return (
    <div className="space-y-6">
      {/* Module Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Multi-Site GPS Dispatch &amp; Geofencing
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Monitor field staff across client sites, record verified GPS site shifts, and reallocate schedules instantly.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setDispatchTab('checkin')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 rounded-lg hover:bg-slate-800 dark:hover:bg-blue-700 transition-colors whitespace-nowrap"
          >
            <Navigation className="w-3.5 h-3.5" />
            Log GPS Shift
          </button>
        </div>
      </div>

      {/* Field GPS Summary Strip */}
      <section aria-label="GPS deployment summary">
        <div className="grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-slate-900 border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] divide-y lg:divide-y-0 divide-x divide-slate-200/80">
          <div className="p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Staff On-Site Now</p>
            <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {onSiteCount}/{staff.length}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">In Transit Between Sites</p>
            <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-amber-700 dark:text-amber-400">
              {inTransitCount}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Geofence-Verified Shifts</p>
            <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {verifiedLogsCount}/{dutyLogs.length}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Total Site Hours Logged</p>
            <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {totalLoggedHours.toFixed(1)}h
            </p>
          </div>
        </div>
      </section>

      {/* Top Split: Interactive Live Map + Streamlined Tabbed Dispatch Console */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-stretch">
        {/* Live Multi-Site GPS Map */}
        <div className="xl:col-span-2 bg-white dark:bg-slate-900 border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Multi-Location Live GPS Map
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {clients.length} client geofences · {staff.length} tracked field staff
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
              <span>Blue pin: Client Site</span>
              <span aria-hidden="true">·</span>
              <span>Dark marker: Live Staff GPS</span>
            </div>
          </div>

          <div
            className="relative w-full flex-1 min-h-[480px] bg-slate-100 dark:bg-slate-800"
            data-testid="gps-map-viewport"
          >
            {MAPS_API_KEY ? (
              <div className="absolute inset-0 w-full h-full">
                <APIProvider apiKey={MAPS_API_KEY} libraries={['marker']}>
                  <GoogleMap
                    mapId="DEMO_MAP_ID"
                    defaultZoom={11}
                    defaultCenter={{ lat: 19.072, lng: 72.895 }}
                    gestureHandling="greedy"
                    internalUsageAttributionIds={[
                      'gmp_mcp_codeassist_v1_aistudio',
                    ]}
                    style={{ width: '100%', height: '100%' }}
                  >
                    <MapCameraController
                      target={
                        selectedClient
                          ? { lat: selectedClient.lat, lng: selectedClient.lng }
                          : selectedStaff
                            ? {
                                lat: selectedStaff.currentLat,
                                lng: selectedStaff.currentLng,
                              }
                            : null
                      }
                    />
                    {clients.map((site) => (
                      <AdvancedMarker
                        key={site.id}
                        position={{ lat: site.lat, lng: site.lng }}
                        title={site.name}
                        onClick={() => setSelectedPinId(site.id)}
                      >
                        <Pin
                          background={theme.swatches.accent}
                          borderColor={theme.swatches.sidebar}
                          glyphColor="#ffffff"
                        />
                      </AdvancedMarker>
                    ))}

                    {staff.map((member) => (
                      <AdvancedMarker
                        key={member.id}
                        position={{
                          lat: member.currentLat,
                          lng: member.currentLng,
                        }}
                        title={`${member.name} (${member.status})`}
                        onClick={() => setSelectedPinId(member.id)}
                      >
                        <div className="bg-slate-900 text-white text-[11px] font-medium px-2 py-1 rounded-md shadow-md border border-white/80 whitespace-nowrap">
                          {member.name.split(' ')[0]} · {member.status}
                        </div>
                      </AdvancedMarker>
                    ))}

                    {selectedClient && (
                      <InfoWindow
                        position={{
                          lat: selectedClient.lat,
                          lng: selectedClient.lng,
                        }}
                        onCloseClick={() => setSelectedPinId(null)}
                      >
                        <div className="p-1 max-w-[220px] space-y-1 text-slate-900">
                          <p className="font-semibold text-xs text-slate-900">
                            {selectedClient.name}
                          </p>
                          <p className="text-[11px] text-slate-600">
                            {selectedClient.siteCode} ·{' '}
                            {selectedClient.workCategory}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {selectedClient.address}
                          </p>
                          <p className="text-[11px] font-mono text-emerald-700">
                            Geofence: {selectedClient.geofenceRadiusMeters}m
                          </p>
                        </div>
                      </InfoWindow>
                    )}

                    {selectedStaff && (
                      <InfoWindow
                        position={{
                          lat: selectedStaff.currentLat,
                          lng: selectedStaff.currentLng,
                        }}
                        onCloseClick={() => setSelectedPinId(null)}
                      >
                        <div className="p-1 max-w-[220px] space-y-1 text-slate-900">
                          <p className="font-semibold text-xs text-slate-900">
                            {selectedStaff.name}
                          </p>
                          <p className="text-[11px] text-slate-600">
                            {selectedStaff.designation}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Site: {clientById[selectedStaff.currentSiteId]?.name}
                          </p>
                          <p className="text-[11px] font-mono text-slate-700">
                            {selectedStaff.currentLat.toFixed(4)},{' '}
                            {selectedStaff.currentLng.toFixed(4)}
                          </p>
                        </div>
                      </InfoWindow>
                    )}
                  </GoogleMap>
                </APIProvider>
              </div>
            ) : (
              <div className="absolute inset-0 w-full h-full bg-[#eef2f6] dark:bg-slate-950 overflow-hidden select-none">
                <svg
                  className="absolute inset-0 w-full h-full"
                  viewBox="0 0 1000 500"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <defs>
                    <pattern
                      id="gpsGrid"
                      width="50"
                      height="50"
                      patternUnits="userSpaceOnUse"
                    >
                      <path
                        d="M 50 0 L 0 0 0 50"
                        fill="none"
                        stroke={isDark ? '#1e293b' : '#cbd5e1'}
                        strokeWidth="0.7"
                      />
                    </pattern>
                  </defs>
                  <rect width="1000" height="500" fill="url(#gpsGrid)" />
                  <path
                    d="M 0 380 Q 320 260 540 240 T 1000 180"
                    fill="none"
                    stroke={isDark ? '#334155' : '#cbd5e1'}
                    strokeWidth="2.5"
                  />
                  <path
                    d="M 180 0 Q 260 220 240 500"
                    fill="none"
                    stroke={isDark ? '#334155' : '#cbd5e1'}
                    strokeWidth="2"
                  />
                </svg>

                {clients.map((site) => {
                  const { xPct, yPct } = projectCoord(site.lat, site.lng);
                  const active = selectedPinId === site.id;
                  return (
                    <button
                      key={site.id}
                      type="button"
                      onClick={() => setSelectedPinId(site.id)}
                      style={{ left: `${xPct}%`, top: `${yPct}%` }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center group focus:outline-none ${
                        active ? 'z-30' : 'z-10'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-full flex items-center justify-center border-2 transition-transform ${
                          active
                            ? 'bg-blue-700 border-white text-white scale-110 shadow-md'
                            : 'bg-white dark:bg-slate-900 border-blue-700 text-blue-700 dark:text-blue-300 shadow-xs'
                        }`}
                      >
                        <MapPin className="w-4 h-4" />
                      </span>
                      <span className="mt-1 px-2 py-0.5 text-[11px] font-medium bg-white/95 dark:bg-slate-900/95 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 rounded shadow-xs whitespace-nowrap">
                        {site.siteCode} · {site.name}
                      </span>
                    </button>
                  );
                })}

                {staff.map((member) => {
                  const { xPct, yPct } = projectCoord(
                    member.currentLat,
                    member.currentLng
                  );
                  const active = selectedPinId === member.id;
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => setSelectedPinId(member.id)}
                      style={{
                        left: `${Math.min(92, xPct + 3)}%`,
                        top: `${Math.max(10, yPct - 7)}%`,
                      }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-transform shadow-sm border ${
                        active
                          ? 'bg-slate-900 dark:bg-blue-600 text-white border-blue-400 z-40 scale-105'
                          : 'bg-slate-900/90 dark:bg-slate-800 text-white border-white/70 z-20 hover:bg-slate-900'
                      }`}
                    >
                      {member.name.split(' ')[0]} · {member.status}
                    </button>
                  );
                })}

                {(selectedClient || selectedStaff) && (
                  <div className="absolute bottom-4 left-4 right-4 sm:right-auto sm:w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 shadow-sm z-40">
                    {selectedClient ? (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {selectedClient.name}
                          </p>
                          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            {selectedClient.siteCode}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {selectedClient.address}
                        </p>
                        <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {selectedClient.lat.toFixed(4)},{' '}
                          {selectedClient.lng.toFixed(4)} · Geofence{' '}
                          {selectedClient.geofenceRadiusMeters}m
                        </p>
                      </div>
                    ) : selectedStaff ? (
                      <div className="space-y-1">
                        <div className="flex items-center gap-2.5">
                          <StaffAvatar
                            src={selectedStaff.avatarUrl}
                            name={selectedStaff.name}
                            size="sm"
                          />
                          <div>
                            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {selectedStaff.name}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {selectedStaff.designation}
                            </p>
                          </div>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 pt-1">
                          Active at{' '}
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            {clientById[selectedStaff.currentSiteId]?.name}
                          </span>{' '}
                          since {selectedStaff.lastCheckInAt}
                        </p>
                        <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          GPS: {selectedStaff.currentLat.toFixed(5)},{' '}
                          {selectedStaff.currentLng.toFixed(5)}
                        </p>
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Client Geofence Quick-Focus Footer Strip */}
          <div className="px-5 py-3 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/55 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
              Focus Site:
            </span>
            {clients.map((site) => {
              const active = selectedPinId === site.id;
              return (
                <button
                  key={site.id}
                  type="button"
                  onClick={() => setSelectedPinId(site.id)}
                  className={`px-2.5 py-1 text-xs rounded-md border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-500'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  {site.siteCode} · {site.name.split(' ')[0]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Column: Clean 3-Tab Field Dispatch Console */}
        <aside className="bg-white dark:bg-slate-900 border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col overflow-hidden">
          <div className="p-3 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/55">
            <div
              role="tablist"
              aria-label="Field dispatch controls"
              className="grid grid-cols-3 gap-1 p-0.5 bg-slate-200/60 rounded-lg"
            >
              {(
                [
                  { id: 'roster', label: 'Live Roster', icon: Users },
                  { id: 'checkin', label: 'Log Shift', icon: Navigation },
                  { id: 'reallocate', label: 'Reallocate', icon: RefreshCw },
                ] as Array<{
                  id: DispatchTab;
                  label: string;
                  icon: typeof Users;
                }>
              ).map((tab) => {
                const Icon = tab.icon;
                const active = dispatchTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setDispatchTab(tab.id)}
                    className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-5 flex-1 overflow-y-auto">
            {dispatchTab === 'roster' && (
              <div className="space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Field Team GPS Roster
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Click any staff member to center the live map on their current site coordinates.
                  </p>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800/80 border-t border-slate-100 dark:border-slate-800/80">
                  {staff.map((member) => {
                    const site = clientById[member.currentSiteId];
                    const st = statusTone(member.status);
                    const focused = selectedPinId === member.id;
                    const memberLogs = dutyLogs.filter(
                      (l) => l.staffId === member.id
                    );
                    const hrs = memberLogs.reduce(
                      (sum, l) => sum + l.hoursWorked,
                      0
                    );
                    return (
                      <div
                        key={member.id}
                        className={`py-3 transition-colors ${
                          focused ? 'bg-blue-50/50 -mx-5 px-5' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedPinId(member.id)}
                          className="w-full text-left flex items-start justify-between gap-3"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <StaffAvatar
                              src={member.avatarUrl}
                              name={member.name}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {member.name}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {site?.name || 'Unassigned'}
                              </p>
                              <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                                {site?.siteCode} · Check-in {member.lastCheckInAt}
                              </p>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <p className={`text-xs font-semibold ${st.cls}`}>
                              {st.label}
                            </p>
                            <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                              {hrs.toFixed(1)}h MTD
                            </p>
                          </div>
                        </button>
                        <div className="mt-2 flex items-center gap-3 pl-10">
                          <button
                            type="button"
                            onClick={() => {
                              setCheckInStaffId(member.id);
                              handleSelectClientForCheckIn(member.currentSiteId);
                              setDispatchTab('checkin');
                            }}
                            className="text-[11px] font-medium text-blue-700 dark:text-blue-300 hover:underline"
                          >
                            Log Shift
                          </button>
                          <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                            ·
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setReallocStaffId(member.id);
                              setReallocClientId(member.currentSiteId);
                              setDispatchTab('reallocate');
                            }}
                            className="text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:underline"
                          >
                            Reallocate Site
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {dispatchTab === 'checkin' && (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Log Multi-Site GPS Shift
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Verified site hours feed payroll automatically.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCaptureBrowserGps}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-300 hover:text-blue-800 dark:hover:text-blue-200 whitespace-nowrap"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    My GPS
                  </button>
                </div>

                <form onSubmit={handleSubmitCheckIn} className="space-y-3">
                  <div>
                    <label
                      htmlFor="gps-staff"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Staff Member
                    </label>
                    <select
                      id="gps-staff"
                      value={checkInStaffId}
                      onChange={(e) => setCheckInStaffId(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                    >
                      {staff.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="gps-client"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Client Location
                    </label>
                    <select
                      id="gps-client"
                      value={checkInClientId}
                      onChange={(e) =>
                        handleSelectClientForCheckIn(e.target.value)
                      }
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                    >
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.siteCode})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="gps-date"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Work Date
                      </label>
                      <input
                        id="gps-date"
                        type="date"
                        value={workDate}
                        onChange={(e) => setWorkDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 dark:border-slate-800 rounded-lg"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="gps-hours"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Site Hours
                      </label>
                      <input
                        id="gps-hours"
                        type="number"
                        step="0.25"
                        min="0.25"
                        max="24"
                        value={hoursWorked}
                        onChange={(e) => setHoursWorked(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 dark:border-slate-800 rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="gps-in"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Check-In
                      </label>
                      <input
                        id="gps-in"
                        type="time"
                        value={checkInTime}
                        onChange={(e) => setCheckInTime(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 dark:border-slate-800 rounded-lg"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="gps-out"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Check-Out
                      </label>
                      <input
                        id="gps-out"
                        type="time"
                        value={checkOutTime}
                        onChange={(e) => setCheckOutTime(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 dark:border-slate-800 rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor="gps-lat"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Latitude
                      </label>
                      <input
                        id="gps-lat"
                        type="text"
                        value={latInput}
                        onChange={(e) => setLatInput(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 dark:border-slate-800 rounded-lg"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="gps-lng"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Longitude
                      </label>
                      <input
                        id="gps-lng"
                        type="text"
                        value={lngInput}
                        onChange={(e) => setLngInput(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 dark:border-slate-800 rounded-lg"
                      />
                    </div>
                  </div>

                  {liveGeofencePreview && (
                    <p
                      className={`text-xs font-mono tabular-nums ${
                        liveGeofencePreview.verified
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {liveGeofencePreview.verified
                        ? `Geofence Verified (${liveGeofencePreview.distanceMeters}m from pin)`
                        : `Outside Geofence (${liveGeofencePreview.distanceMeters}m away)`}
                    </p>
                  )}

                  <div>
                    <label
                      htmlFor="gps-notes"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Work Summary
                    </label>
                    <input
                      id="gps-notes"
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="e.g., Afternoon TDS & invoice audit"
                      className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-800 rounded-lg"
                    />
                  </div>

                  {formError && (
                    <p className="text-xs text-red-700 dark:text-red-400 font-medium">
                      {formError}
                    </p>
                  )}
                  {geoStatus && (
                    <p className="text-xs text-slate-600 dark:text-slate-300">{geoStatus}</p>
                  )}

                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 rounded-lg hover:bg-slate-800 dark:hover:bg-blue-700 transition-colors inline-flex items-center justify-center gap-1.5"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    Record GPS Site Shift
                  </button>
                </form>
              </div>
            )}

            {dispatchTab === 'reallocate' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Reallocate Field Schedule
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Move a staff member to another client site and notify the operations dashboard immediately.
                  </p>
                </div>

                <form onSubmit={handleSubmitReallocation} className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="realloc-staff"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Staff Member
                    </label>
                    <select
                      id="realloc-staff"
                      aria-label="Staff member to reallocate"
                      value={reallocStaffId}
                      onChange={(e) => setReallocStaffId(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                    >
                      {staff.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.designation})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="realloc-client"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Destination Client Site
                    </label>
                    <select
                      id="realloc-client"
                      aria-label="Destination client site"
                      value={reallocClientId}
                      onChange={(e) => setReallocClientId(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                    >
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.siteCode})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="realloc-status"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Updated Presence Status
                    </label>
                    <select
                      id="realloc-status"
                      aria-label="Updated presence status"
                      value={reallocStatus}
                      onChange={(e) =>
                        setReallocStatus(
                          e.target.value as StaffMember['status']
                        )
                      }
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                    >
                      <option value="on-site">On-Site</option>
                      <option value="in-transit">In Transit</option>
                      <option value="remote">Remote</option>
                    </select>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 rounded-lg hover:bg-slate-800 dark:hover:bg-blue-700 transition-colors inline-flex items-center justify-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Update Site Allocation
                  </button>
                </form>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Universal Search & Shift-Date Filter Bar */}
      <ModuleFilterBar
        value={filter}
        onChange={setFilter}
        searchPlaceholder="Search GPS shifts by staff name, client site, work notes, or status..."
        dateLabel="Shift Date"
        resultCount={filteredDutyLogs.length}
        totalCount={dutyLogs.length}
        resultLabel="GPS shifts"
        hasExtraActive={
          ledgerStaffFilter !== 'all' || ledgerClientFilter !== 'all'
        }
        onResetExtra={() => {
          setLedgerStaffFilter('all');
          setLedgerClientFilter('all');
        }}
        testIdPrefix="gps"
        extraControls={
          <>
            <select
              aria-label="Filter shifts by staff"
              value={ledgerStaffFilter}
              onChange={(e) => setLedgerStaffFilter(e.target.value)}
              className="h-9 px-3 text-xs font-medium bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-300 focus:bg-white dark:focus:bg-slate-900"
            >
              <option value="all">All Staff ({dutyLogs.length})</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter shifts by client site"
              value={ledgerClientFilter}
              onChange={(e) => setLedgerClientFilter(e.target.value)}
              className="h-9 px-3 text-xs font-medium bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-300 focus:bg-white dark:focus:bg-slate-900"
            >
              <option value="all">All Client Sites</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </>
        }
      />

      {/* Multi-Site Daily Duty Log Ledger */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              GPS-Verified Site Duty Ledger
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Edit shift hours or remove incorrect entries — monthly payroll and client hours recalculate immediately.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
            Filtered Total: <strong className="text-slate-900 dark:text-slate-100">{totalLoggedHours.toFixed(1)}h</strong> · {verifiedLogsCount} verified
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/55 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3.5 px-6">Date &amp; Window</th>
                <th className="py-3.5 px-4">Staff Member</th>
                <th className="py-3.5 px-4">Client Location</th>
                <th className="py-3.5 px-4">GPS Verification</th>
                <th className="py-3.5 px-4">Notes</th>
                <th className="py-3.5 px-4 text-right">Hours</th>
                <th className="py-3.5 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {filteredDutyLogs.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    No GPS duty shifts match your current date range or search query.
                  </td>
                </tr>
              ) : (
                filteredDutyLogs.map((log) => (
                  <tr
                    key={log.id}
                    data-testid={`gps-log-row-${log.id}`}
                    className="hover:bg-slate-50/60 dark:hover:bg-slate-800/60 transition-colors"
                  >
                    <td className="py-4 px-6 whitespace-nowrap font-mono tabular-nums text-xs text-slate-800 dark:text-slate-200">
                      {log.workDate}
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {log.checkInTime} – {log.checkOutTime || 'Active'}
                      </div>
                    </td>
                    <td className="py-4 px-4 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {log.staffName}
                    </td>
                    <td className="py-4 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {log.clientName}
                    </td>
                    <td className="py-4 px-4 whitespace-nowrap">
                      <span
                        className={`text-xs font-medium ${
                          log.geofenceVerified
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {log.geofenceVerified
                          ? 'Inside Geofence'
                          : 'Off-Site Ping'}
                      </span>
                      <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {log.distanceMeters}m · {log.lat.toFixed(4)},{' '}
                        {log.lng.toFixed(4)}
                      </div>
                    </td>
                    <td className="py-4 px-4 text-xs text-slate-600 dark:text-slate-300 max-w-xs truncate">
                      {log.notes}
                    </td>
                    <td className="py-4 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {log.hoursWorked.toFixed(1)}h
                    </td>
                    <td className="py-4 px-6 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingLog(log)}
                          aria-label={`Edit shift for ${log.staffName} on ${log.workDate}`}
                          data-testid={`edit-gps-${log.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:border-blue-300 dark:hover:border-blue-400/50 hover:text-blue-700 dark:hover:text-blue-300 transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingLog(log)}
                          aria-label={`Delete shift for ${log.staffName} on ${log.workDate}`}
                          data-testid={`delete-gps-${log.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:border-red-300 dark:hover:border-red-700/80 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <EditDutyLogModal
        log={editingLog}
        clients={clients}
        onClose={() => setEditingLog(null)}
        onSave={onEditDutyLog}
      />

      <ConfirmDeleteModal
        isOpen={Boolean(deletingLog)}
        title="Delete GPS Duty Shift"
        entryLabel={
          deletingLog
            ? `${deletingLog.staffName} · ${deletingLog.clientName} (${deletingLog.workDate}, ${deletingLog.hoursWorked}h)`
            : ''
        }
        impactNote="Deleting this posted GPS shift deducts its logged hours from the staff member's monthly salary sheet and updates client utilization metrics immediately."
        onCancel={() => setDeletingLog(null)}
        onConfirm={async () => {
          if (deletingLog) {
            await onDeleteDutyLog(deletingLog.id);
          }
        }}
      />
    </div>
  );
}
