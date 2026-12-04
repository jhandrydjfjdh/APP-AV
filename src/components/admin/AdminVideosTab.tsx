import React, { useCallback, useEffect, useState } from 'react';
import { upload as uploadBlob } from '@vercel/blob/client';
import { Film, Link as LinkIcon, PlayCircle, Trash2, Upload, Video } from 'lucide-react';
import { apiFetch, getToken } from '../../lib/api';
import { extractYouTubeId, VIDEO_CATEGORIES } from '../../lib/format';
import type { Settings, VideoItem } from '../../types';

export const AdminVideosTab: React.FC = () => {
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [blobEnabled, setBlobEnabled] = useState(false);
  const [mode, setMode] = useState<'youtube' | 'upload'>('youtube');

  // Form fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<VideoItem['category']>('integral');
  const [durationMin, setDurationMin] = useState(5);
  const [url, setUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const loadVideos = useCallback(async () => {
    const [vidRes, setRes] = await Promise.all([
      apiFetch<{ videos: VideoItem[] }>('/api/videos'),
      apiFetch<{ settings: Settings }>('/api/settings'),
    ]);
    setVideos(vidRes.videos || []);
    setBlobEnabled(Boolean(setRes.settings?.blob_enabled));
  }, []);

  useEffect(() => {
    loadVideos();
  }, [loadVideos]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'youtube') {
        const isYT = Boolean(extractYouTubeId(url));
        await apiFetch('/api/admin/videos', {
          method: 'POST',
          body: JSON.stringify({
            title,
            description,
            category,
            duration_min: durationMin,
            source_type: isYT ? 'youtube' : 'url',
            url,
          }),
        });
      } else {
        if (!file) throw new Error('Selecciona un archivo de video (.mp4, .webm, .mov)');
        if (blobEnabled) {
          const token = getToken();
          const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
          const blob = await uploadBlob(`videos/${Date.now()}_${safeName}`, file, {
            access: 'public',
            handleUploadUrl: '/api/admin/videos/blob-upload',
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          });
          await apiFetch('/api/admin/videos', {
            method: 'POST',
            body: JSON.stringify({
              title: title || file.name,
              description,
              category,
              duration_min: durationMin,
              source_type: 'local',
              url: blob.url,
            }),
          });
        } else {
          const fd = new FormData();
          fd.append('video', file);
          fd.append('title', title || file.name);
          fd.append('description', description);
          fd.append('category', category);
          fd.append('duration_min', String(durationMin));
          await apiFetch('/api/admin/videos/upload', {
            method: 'POST',
            body: fd,
          });
        }
      }

      setTitle('');
      setDescription('');
      setUrl('');
      setFile(null);
      await loadVideos();
    } catch (err: any) {
      setError(err.message || 'No se pudo agregar el video');
    } finally {
      setSubmitting(false);
    }
  }

  async function deleteVideo(id: number) {
    if (!window.confirm('¿Eliminar este video de la biblioteca de Pausas Activas?')) return;
    await apiFetch(`/api/admin/videos/${id}`, { method: 'DELETE' });
    await loadVideos();
  }

  const previewYtId = mode === 'youtube' ? extractYouTubeId(url) : null;

  return (
    <div className="grid lg:grid-cols-12 gap-6">
      {/* Add Video Card */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-6 space-y-4 shadow-sm h-fit"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center">
            <Film className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-extrabold text-slate-900">Agregar Video de Pausa Activa</h3>
            <p className="text-xs text-slate-500">
              Agrega enlaces de YouTube o sube videos descargados localmente.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setMode('youtube')}
            className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
              mode === 'youtube' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
            }`}
          >
            <LinkIcon className="w-3.5 h-3.5" /> YouTube / URL
          </button>
          <button
            type="button"
            onClick={() => setMode('upload')}
            className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
              mode === 'upload' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
            }`}
          >
            <Upload className="w-3.5 h-3.5" /> Subir Video Local
          </button>
        </div>

        <div>
          <label className="text-xs font-bold text-slate-700">Título del video *</label>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ej. Estiramiento de cuello y espalda 5 min"
            className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-bold text-slate-700">Categoría</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as VideoItem['category'])}
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
            >
              {Object.entries(VIDEO_CATEGORIES).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-bold text-slate-700">Duración (min)</label>
            <input
              type="number"
              min={1}
              max={60}
              value={durationMin}
              onChange={(e) => setDurationMin(Number(e.target.value))}
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num text-sm"
            />
          </div>
        </div>

        {mode === 'youtube' ? (
          <div>
            <label className="text-xs font-bold text-slate-700">Enlace de YouTube o MP4 *</label>
            <input
              required
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
            />
            {previewYtId && (
              <div className="mt-2 aspect-video rounded-xl overflow-hidden border border-slate-200 bg-black">
                <iframe
                  src={`https://www.youtube.com/embed/${previewYtId}`}
                  title="Vista previa"
                  className="w-full h-full"
                />
              </div>
            )}
          </div>
        ) : (
          <div>
            <label className="text-xs font-bold text-slate-700">
              Archivo de video descargado (.mp4, .webm, .mov) *
            </label>
            <input
              type="file"
              accept="video/*"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="mt-1 w-full text-xs file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:bg-teal-50 file:text-teal-700 file:font-bold border border-slate-300 rounded-xl p-1.5"
            />
          </div>
        )}

        <div>
          <label className="text-xs font-bold text-slate-700">Descripción breve</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Beneficios de la rutina..."
            className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
          />
        </div>

        {error && (
          <div className="p-2.5 rounded-xl bg-rose-50 text-rose-700 text-xs font-semibold">
            {error}
          </div>
        )}

        <button
          disabled={submitting}
          type="submit"
          className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm cursor-pointer disabled:opacity-50"
        >
          {submitting
            ? 'Guardando video...'
            : mode === 'upload'
              ? 'Subir y Publicar Video'
              : 'Agregar a Biblioteca'}
        </button>
      </form>

      {/* Videos Library List */}
      <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-6 space-y-4 shadow-sm">
        <div className="flex items-center justify-between">
          <h4 className="font-extrabold text-slate-900 text-base">
            Biblioteca Activa para Usuarios ({videos.length})
          </h4>
        </div>

        <div className="space-y-3">
          {videos.map((v) => (
            <div
              key={v.id}
              className="p-4 rounded-2xl border border-slate-200 hover:border-teal-300 transition flex items-start justify-between gap-4"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-teal-50 text-teal-700">
                    {VIDEO_CATEGORIES[v.category] || v.category}
                  </span>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 inline-flex items-center gap-1">
                    {v.source_type === 'local' ? (
                      <Video className="w-3 h-3 text-indigo-600" />
                    ) : (
                      <PlayCircle className="w-3 h-3 text-rose-600" />
                    )}
                    {v.source_type === 'local' ? 'Video Local' : 'YouTube / URL'}
                  </span>
                  <span className="font-mono-num text-[11px] text-slate-400">
                    {v.duration_min} min
                  </span>
                </div>
                <h5 className="font-bold text-sm text-slate-900 mt-1.5">{v.title}</h5>
                {v.description && <p className="text-xs text-slate-500 mt-0.5">{v.description}</p>}
                <p className="text-[11px] text-slate-400 mt-1 truncate">{v.url}</p>
              </div>
              <button
                onClick={() => deleteVideo(v.id)}
                className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0 cursor-pointer"
                title="Eliminar video"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
