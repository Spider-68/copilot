type AudioInputDevice = Pick<MediaDeviceInfo, 'deviceId' | 'kind' | 'label'>

const LOOPBACK_LABEL = /monitor|loopback|stereo\s*mix|what\s*u\s*hear|монитор|петля/i

export function findLoopbackDevices(devices: Iterable<AudioInputDevice>): { deviceId: string; label: string }[] {
  const found: { deviceId: string; label: string }[] = []
  for (const device of devices) {
    if (device.kind === 'audioinput' && device.deviceId && LOOPBACK_LABEL.test(device.label)) {
      found.push({ deviceId: device.deviceId, label: device.label })
    }
  }
  return found
}
