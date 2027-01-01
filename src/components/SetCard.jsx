import { ArrowUpRight, Heart } from 'lucide-react';
import ModelStage from './ModelStage.jsx';
import { formatCount, hexToRgba, pad2 } from '../lib.js';

export default function SetCard({ set, index, liked, onOpen, onLike }) {
  const { palette = [] } = set;
  const mediaStyle = {
    backgroundImage: [
      'radial-gradient(ellipse at 50% 38%, rgba(255,255,255,0.82) 0%, rgba(255,255,255,0.25) 44%, rgba(255,255,255,0) 72%)',
      `linear-gradient(155deg, ${hexToRgba(palette[0] || '#E2672B', 0.34)} 0%, ${hexToRgba(palette[1] || '#2B2927', 0.16)} 55%, ${hexToRgba(palette[2] || '#EFE4D0', 0.42)} 100%)`,
    ].join(', '),
  };

  return (
    <article className="set-card">
      <div className="card-media" style={mediaStyle}>
        <div className="card-glow" aria-hidden="true" />
        <ModelStage
          src={set.modelUrl}
          alt={`3D preview of ${set.title}, a clothing set by ${set.designer}`}
          exposure={1.2}
          cameraOrbit="24deg 78deg auto"
          rotationPerSecond="18deg"
        />
        <span className="card-index">{pad2(index + 1)}</span>
        <button
          type="button"
          className={`like-btn card-like ${liked ? 'is-liked' : ''}`}
          onClick={(event) => {
            event.stopPropagation();
            onLike(set.id);
          }}
          aria-label={liked ? `You liked ${set.title}` : `Like ${set.title}`}
          aria-pressed={liked}
        >
          <Heart size={16} fill={liked ? 'currentColor' : 'none'} strokeWidth={2.1} />
          <span>{formatCount(set.likes)}</span>
        </button>
        <span className="card-view" aria-hidden="true">
          View set <ArrowUpRight size={15} />
        </span>
        <button
          type="button"
          className="card-hit"
          onClick={() => onOpen(set.id)}
          aria-label={`Open ${set.title}`}
        />
      </div>

      <div className="card-info">
        <div className="card-meta">
          <span>{set.category}</span>
          <span className="meta-dot" aria-hidden="true" />
          <span>
            {set.pieces?.length || 1} {set.pieces?.length === 1 ? 'piece' : 'pieces'}
          </span>
        </div>
        <h3 className="card-title">
          <button type="button" onClick={() => onOpen(set.id)}>
            {set.title}
          </button>
        </h3>
        <div className="card-foot">
          <span className="card-designer">by {set.designer}</span>
          <span className="card-palette" aria-label="Colour palette">
            {palette.slice(0, 4).map((color, i) => (
              <span key={`${color}-${i}`} style={{ background: color }} />
            ))}
          </span>
        </div>
      </div>
    </article>
  );
}
