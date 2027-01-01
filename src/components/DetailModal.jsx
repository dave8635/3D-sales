import { useEffect, useRef } from 'react';
import { Check, Download, Heart, Move3D, X } from 'lucide-react';
import ModelStage from './ModelStage.jsx';
import { formatBytes, formatCount, formatDate, paletteBackground, slugify } from '../lib.js';

export default function DetailModal({ set, liked, onClose, onLike }) {
  const closeRef = useRef(null);
  const stageStyle = paletteBackground(set.palette, 1);

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="detail-modal" role="dialog" aria-modal="true" aria-labelledby="detail-title">
        <button type="button" className="icon-btn detail-close" onClick={onClose} aria-label="Close set details" ref={closeRef}>
          <X size={20} />
        </button>

        <div className="detail-stage" style={stageStyle}>
          <ModelStage
            src={set.modelUrl}
            alt={`3D model of ${set.title} by ${set.designer}`}
            interactive
            exposure={1.2}
            cameraOrbit="22deg 80deg 112%"
            rotationPerSecond="10deg"
          />
          <span className="orbit-hint">
            <Move3D size={15} /> Drag to orbit · scroll to zoom
          </span>
        </div>

        <div className="detail-info">
          <p className="eyebrow">{set.category}</p>
          <h2 id="detail-title">{set.title}</h2>
          <p className="detail-by">by {set.designer}</p>
          <p className="detail-desc">{set.description || 'No description added for this set yet.'}</p>

          <div className="detail-block">
            <h3>The set</h3>
            <ul className="piece-list">
              {(set.pieces?.length ? set.pieces : ['Clothing set']).map((piece) => (
                <li key={piece}>
                  <span className="piece-check">
                    <Check size={12} strokeWidth={3} />
                  </span>
                  {piece}
                </li>
              ))}
            </ul>
          </div>

          <div className="detail-block">
            <h3>Palette</h3>
            <div className="palette-row">
              {(set.palette || []).map((color, i) => (
                <div className="swatch-item" key={`${color}-${i}`}>
                  <span className="swatch" style={{ background: color }} />
                  <code>{color}</code>
                </div>
              ))}
            </div>
          </div>

          {set.tags?.length > 0 && (
            <div className="detail-block">
              <h3>Tags</h3>
              <div className="tag-row">
                {set.tags.map((tag) => (
                  <span className="tag" key={tag}>
                    #{tag}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="detail-actions">
            <button
              type="button"
              className={`btn ${liked ? 'btn-liked' : 'btn-primary'}`}
              onClick={() => onLike(set.id)}
              aria-pressed={liked}
            >
              <Heart size={17} fill={liked ? 'currentColor' : 'none'} />
              {liked ? 'Liked' : 'Like this set'}
              <span className="like-count">{formatCount(set.likes)}</span>
            </button>
            <a className="btn btn-ghost" href={set.modelUrl} download={`${slugify(set.title)}.glb`}>
              <Download size={17} /> Download .GLB
            </a>
          </div>

          <p className="detail-meta">
            Posted {formatDate(set.createdAt)} <span aria-hidden="true">·</span> {formatBytes(set.fileSize)} GLB file
          </p>
        </div>
      </div>
    </div>
  );
}
