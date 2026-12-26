import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { mockEngine } from './mockEngine';
import { evaluateTelemetryThresholds } from './thresholdChecker';
import type {
  AlertItem,
  DataMode,
  Device,
  DeviceSettings,
  NoteItem,
  TelemetryPoint,
} from '../types/waveguard';

const rawMode = (import.meta.env.VITE_DATA_MODE as string | undefined)?.toLowerCase();
export const DATA_MODE: DataMode =
  rawMode === 'live' && isSupabaseConfigured ? 'live' : 'mock';

export const dataService = {
  getMode(): DataMode {
    return DATA_MODE;
  },

  async fetchDevices(): Promise<Device[]> {
    if (DATA_MODE === 'mock' || !supabase) {
      return mockEngine.getDevices();
    }
    const { data, error } = await supabase.from('devices').select('*').order('id');
    if (error) throw error;
    return (data ?? []) as Device[];
  },

  async fetchTelemetry(
    deviceId: string,
    hoursBack = 24,
    limit = 500
  ): Promise<TelemetryPoint[]> {
    if (DATA_MODE === 'mock' || !supabase) {
      return mockEngine.getTelemetry(hoursBack, limit);
    }
    const since = new Date(Date.now() - hoursBack * 3600 * 1000).toISOString();
    const { data, error } = await supabase
      .from('telemetry')
      .select('*')
      .eq('device_id', deviceId)
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return ((data ?? []) as TelemetryPoint[]).reverse();
  },

  subscribeTelemetry(
    deviceId: string,
    onPoint: (point: TelemetryPoint) => void,
    getSettings?: () => DeviceSettings | null
  ): () => void {
    if (DATA_MODE === 'mock' || !supabase) {
      return mockEngine.subscribeTelemetry(onPoint);
    }

    const channel = supabase
      .channel(`telemetry:${deviceId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'telemetry',
          filter: `device_id=eq.${deviceId}`,
        },
        async (payload) => {
          const point = payload.new as TelemetryPoint;
          onPoint(point);

          const settings = getSettings?.();
          if (settings) {
            const breaches = evaluateTelemetryThresholds(point, settings.thresholds);
            for (const breach of breaches) {
              await supabase?.from('alerts').insert({
                device_id: deviceId,
                severity: breach.severity,
                message: breach.message,
                details: breach.details,
                acknowledged: false,
              });
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase?.removeChannel(channel);
    };
  },

  async fetchAlerts(deviceId: string): Promise<AlertItem[]> {
    if (DATA_MODE === 'mock' || !supabase) {
      return mockEngine.getAlerts();
    }
    const { data, error } = await supabase
      .from('alerts')
      .select('*')
      .eq('device_id', deviceId)
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw error;
    return (data ?? []) as AlertItem[];
  },

  subscribeAlerts(deviceId: string, onAlert: (alert: AlertItem) => void): () => void {
    if (DATA_MODE === 'mock' || !supabase) {
      return mockEngine.subscribeAlerts(onAlert);
    }
    const channel = supabase
      .channel(`alerts:${deviceId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'alerts',
          filter: `device_id=eq.${deviceId}`,
        },
        (payload) => {
          onAlert(payload.new as AlertItem);
        }
      )
      .subscribe();

    return () => {
      supabase?.removeChannel(channel);
    };
  },

  async acknowledgeAlert(alertId: string): Promise<void> {
    if (DATA_MODE === 'mock' || !supabase) {
      mockEngine.acknowledgeAlert(alertId);
      return;
    }
    const { error } = await supabase
      .from('alerts')
      .update({ acknowledged: true })
      .eq('id', alertId);
    if (error) throw error;
  },

  async fetchNotes(deviceId: string): Promise<NoteItem[]> {
    if (DATA_MODE === 'mock' || !supabase) {
      return mockEngine.getNotes();
    }
    const { data, error } = await supabase
      .from('notes')
      .select('*')
      .eq('device_id', deviceId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []) as NoteItem[];
  },

  async createNote(
    input: Pick<NoteItem, 'device_id' | 'category' | 'title' | 'body' | 'sensor_snapshot' | 'user_id'>
  ): Promise<NoteItem> {
    if (DATA_MODE === 'mock' || !supabase) {
      return mockEngine.createNote(input);
    }
    const { data, error } = await supabase
      .from('notes')
      .insert(input)
      .select()
      .single();
    if (error) throw error;
    return data as NoteItem;
  },

  async updateNote(
    id: string,
    patch: Partial<Pick<NoteItem, 'category' | 'title' | 'body'>>
  ): Promise<NoteItem | null> {
    if (DATA_MODE === 'mock' || !supabase) {
      return mockEngine.updateNote(id, patch);
    }
    const { data, error } = await supabase
      .from('notes')
      .update(patch)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data as NoteItem;
  },

  async deleteNote(id: string): Promise<void> {
    if (DATA_MODE === 'mock' || !supabase) {
      mockEngine.deleteNote(id);
      return;
    }
    const { error } = await supabase.from('notes').delete().eq('id', id);
    if (error) throw error;
  },

  async fetchSettings(deviceId: string): Promise<DeviceSettings> {
    if (DATA_MODE === 'mock' || !supabase) {
      return mockEngine.getSettings();
    }
    const { data, error } = await supabase
      .from('settings')
      .select('*')
      .eq('device_id', deviceId)
      .single();
    if (error) throw error;
    return data as DeviceSettings;
  },

  async saveSettings(settings: DeviceSettings): Promise<DeviceSettings> {
    if (DATA_MODE === 'mock' || !supabase) {
      return mockEngine.saveSettings(settings);
    }
    const { data, error } = await supabase
      .from('settings')
      .upsert(settings, { onConflict: 'device_id' })
      .select()
      .single();
    if (error) throw error;
    return data as DeviceSettings;
  },
};
