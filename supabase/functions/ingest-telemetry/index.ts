import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-device-key',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const expectedKey = Deno.env.get('DEVICE_API_KEY');
  const providedKey = req.headers.get('x-device-key');

  if (!expectedKey || providedKey !== expectedKey) {
    return new Response(JSON.stringify({ error: 'Unauthorized device key' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    const body = await req.json();
    const deviceId = String(body.device_id || 'WAVEGUARD_001');

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const payload = {
      device_id: deviceId,
      wave_height_cm: Number(body.wave_height_cm),
      wave_period_s: Number(body.wave_period_s),
      accel_z: Number(body.accel_z),
      tilt_deg: Number(body.tilt_deg),
      voltage_v: Number(body.voltage_v),
      current_a: Number(body.current_a),
      power_w: Number(body.power_w),
      energy_wh: Number(body.energy_wh ?? 0),
    };

    const { error: insertError } = await supabase.from('telemetry').insert(payload);
    if (insertError) {
      return new Response(JSON.stringify({ error: insertError.message }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    await supabase
      .from('devices')
      .update({ last_seen: new Date().toISOString(), status: 'online' })
      .eq('id', deviceId);

    return new Response(JSON.stringify({ ok: true }), {
      status: 201,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Invalid JSON payload' }),
      {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
