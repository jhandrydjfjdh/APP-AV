import React, { useMemo, useState } from 'react';
import { Clock, ExternalLink, Film, PlayCircle, Search, Video } from 'lucide-react';
import { extractYouTubeId, VIDEO_CATEGORIES } from '../../lib/format';
import type { VideoItem } from '../../types';

interface Props {
  videos: VideoItem[];
  onSelectVideo?: (video: VideoItem) => void;
}

export const VideosModule: React.FC<Props> = ({ videos, onSelectVideo }) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [activeVideo, setActiveVideo] = useState<VideoItem | null>(videos[0] || null);

  const filtered = useMemo(() => {
    return videos.filter((v) => {
      const catOk = selectedCategory === 'all' || v.category === selectedCategory;
      const q = search.trim().toLowerCase();
      const qOk =
        !q ||
        v.title.toLowerCase().includes(q) ||
        (v.description || '').toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [videos, selectedCategory, search]);

  function handlePick(v: VideoItem) {
    setActiveVideo(v);
    onSelectVideo?.(v);
  }

  const ytId = activeVideo?.source_type === 'youtube' ? extractYouTubeId(activeVideo.url) : null;

  return (
    <div className="space-y-5">
      {/* Player area */}
      {activeVideo ? (
        <div className="bg-slate-900 rounded-2xl overflow-hidden border border-slate-800 shadow-lg">
          <div className="aspect-video w-full bg-black">
            {activeVideo.source_type === 'youtube' && ytId ? (
              <iframe
                key={activeVideo.id}
                src={`https://www.youtube.com/embed/${ytId}?rel=0&modestbranding=1`}
                title={activeVideo.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full"
              />
            ) : (
              <video
                key={activeVideo.id}
                src={activeVideo.url}
                controls
                className="w-full h-full object-contain bg-black"
              />
            )}
          </div>
          <div className="p-4 sm:p-5 bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs text-teal-300 font-semibold">
                <span className="px-2 py-0.5 rounded-md bg-teal-500/20 border border-teal-400/30">
                  {VIDEO_CATEGORIES[activeVideo.category] || activeVideo.category}
                </span>
                <span className="flex items-center gap-1 text-slate-300">
                  <Clock className="w-3.5 h-3.5" />
                  {activeVideo.duration_min} min
                </span>
                <span className="uppercase text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                  {activeVideo.source_type === 'local'
                    ? 'Video Local'
                    : activeVideo.source_type === 'youtube'
                      ? 'YouTube'
                      : 'Enlace'}
                </span>
              </div>
              <h4 className="font-bold text-base sm:text-lg mt-1.5">{activeVideo.title}</h4>
              {activeVideo.description && (
                <p className="text-xs sm:text-sm text-slate-300 mt-1">{activeVideo.description}</p>
              )}
            </div>
            {activeVideo.source_type !== 'local' && (
              <a
                href={activeVideo.url}
                target="_blank"
                rel="noreferrer"
                className="shrink-0 inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition"
              >
                Abrir enlace
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      ) : (
        <div className="p-10 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-300 text-slate-500">
          <Film className="w-10 h-10 mx-auto text-slate-400 mb-2" />
          <p className="text-sm font-medium">Aún no hay videos cargados por el Administrador.</p>
        </div>
      )}

      {/* Filter bar */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-teal-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Todos ({videos.length})
          </button>
          {Object.entries(VIDEO_CATEGORIES).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setSelectedCategory(k)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                selectedCategory === k
                  ? 'bg-teal-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative sm:w-56">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar video..."
            className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>
      </div>

      {/* Video grid */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {filtered.map((v) => {
          const isSelected = activeVideo?.id === v.id;
          return (
            <button
              key={v.id}
              onClick={() => handlePick(v)}
              className={`text-left p-3.5 rounded-2xl border transition flex flex-col justify-between gap-2 cursor-pointer ${
                isSelected
                  ? 'border-teal-500 bg-teal-50/70 ring-1 ring-teal-500'
                  : 'border-slate-200 bg-white hover:border-teal-300 hover:bg-slate-50'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-teal-700 bg-teal-100/70 px-2 py-0.5 rounded-md">
                    {VIDEO_CATEGORIES[v.category] || v.category}
                  </span>
                  <span className="text-[11px] font-mono-num text-slate-500 flex items-center gap-1">
                    {v.source_type === 'local' ? (
                      <Video className="w-3 h-3 text-indigo-500" />
                    ) : (
                      <PlayCircle className="w-3 h-3 text-rose-500" />
                    )}
                    {v.duration_min}m
                  </span>
                </div>
                <p className="font-bold text-sm text-slate-800 mt-2 line-clamp-2">{v.title}</p>
                {v.description && (
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2">{v.description}</p>
                )}
              </div>
              <div className="text-[11px] font-semibold text-teal-700 flex items-center gap-1 pt-1">
                <PlayCircle className="w-3.5 h-3.5" />
                {isSelected ? 'Reproduciendo ahora' : 'Ver video'}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
