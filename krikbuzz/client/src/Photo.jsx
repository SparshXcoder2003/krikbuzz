import { useState } from 'react';
import { api } from './api.js';

export function Avatar({ id, name, version = 0 }) {
  const [failed, setFailed] = useState(null);
  const src = `/api/users/${id}/photo?v=${version}`;
  return !id || failed === src
    ? <span className="avatar">{name[0]?.toUpperCase()}</span>
    : <img className="avatar" src={src} alt="" referrerPolicy="no-referrer" onError={() => setFailed(src)} />;
}

// Crop to a small square so the upload stays tiny.
async function shrink(file) {
  const img = await createImageBitmap(file);
  const side = Math.min(img.width, img.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  canvas.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 96, 96);
  return canvas.toDataURL('image/jpeg', 0.75);
}

export function PhotoPicker({ session, onError }) {
  const [version, setVersion] = useState(0);
  async function pick(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      await api('/api/me/photo', { photo: await shrink(file) }, session.token);
      setVersion(Date.now());
    } catch (err) { onError(err.message); }
  }
  return <label className="picker" title="Change profile photo">
    <Avatar id={session.user.id} name={session.user.name} version={version} />
    <input type="file" accept="image/*" aria-label="Change profile photo" onChange={pick} />
  </label>;
}
