import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Plus,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import ModelStage from './components/ModelStage.jsx';
import SetCard from './components/SetCard.jsx';
import DetailModal from './components/DetailModal.jsx';
import PostModal from './components/PostModal.jsx';
import { CATEGORIES, formatBytes, formatCount, pad2, paletteBackground } from './lib.js';

const LIKED_KEY = 'vestra:liked';
const TICKER_WORDS = ['Upload your set', 'Orbit in 3D', 'Discover new silhouettes', 'GLB ready', 'Open to every designer'];

function readLiked() {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(LIKED_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function readSelectedFromUrl() {
  try {
    return new URLSearchParams(window.location.search).get('set');
  } catch {
    return null;
  }
}

function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
      <path d="M16 1.5c1.4 8.8 5.7 13.1 14.5 14.5C21.7 17.4 17.4 21.7 16 30.5 14.6 21.7 10.3 17.4 1.5 16 10.3 14.6 14.6 10.3 16 1.5Z" fill="currentColor" />
    </svg>
  );
}

function Brand({ light = false }) {
  return (
    <a className={`brand ${light ? 'brand-light' : ''}`} href="#top" aria-label="VESTRA home">
      <span className="brand-symbol">
        <BrandMark />
      </span>
      <span className="brand-word">VESTRA</span>
    </a>
  );
}

export default function App() {
  const [sets, setSets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const [postOpen, setPostOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(readSelectedFromUrl);
  const [likedIds, setLikedIds] = useState(readLiked);

  const [category, setCategory] = useState('All');
  const [query, setQuery] = useState('');
  const [toast, setToast] = useState(null);

  const searchRef = useRef(null);
  const likingRef = useRef(new Set());
  const toastTimer = useRef(null);

  const showToast = useCallback((message, tone = 'success') => {
    setToast({ message, tone, key: Date.now() });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  useEffect(() => {
    return () => window.clearTimeout(toastTimer.current);
  }, []);

  /* Load the library. */
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError('');

    fetch('/api/sets')
      .then(async (response) => {
        if (!response.ok) throw new Error('The library could not be loaded.');
        const data = await response.json();
        if (!Array.isArray(data)) throw new Error('The library sent an unexpected response.');
        return data;
      })
      .then((data) => {
        if (cancelled) return;
        setSets(data);
        setLoading(false);
      })
      .catch((error) => {
        if (cancelled) return;
        setLoadError(error.message || 'The library could not be loaded.');
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  /* Drop a stale ?set= parameter after loading. */
  useEffect(() => {
    if (loading || !selectedId) return;
    if (!sets.some((item) => item.id === selectedId)) setSelectedId(null);
  }, [loading, sets, selectedId]);

  /* Keep the open set in the URL so it can be shared. */
  useEffect(() => {
    const url = new URL(window.location.href);
    if (selectedId) url.searchParams.set('set', selectedId);
    else url.searchParams.delete('set');
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
  }, [selectedId]);

  /* Lock the page and close modals on Escape. */
  useEffect(() => {
    if (!postOpen && !selectedId) return undefined;
    document.body.classList.add('modal-open');

    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      if (postOpen) setPostOpen(false);
      else setSelectedId(null);
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.classList.remove('modal-open');
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [postOpen, selectedId]);

  const featured = useMemo(() => sets.find((item) => item.featured) || sets[0] || null, [sets]);
  const featuredIndex = featured ? sets.findIndex((item) => item.id === featured.id) : 0;
  const designerCount = useMemo(() => new Set(sets.map((item) => item.designer)).size, [sets]);
  const totalLikes = useMemo(() => sets.reduce((sum, item) => sum + (Number(item.likes) || 0), 0), [sets]);
  const categories = useMemo(
    () => ['All', ...CATEGORIES.filter((item) => sets.some((set) => set.category === item))],
    [sets],
  );

  const filteredSets = useMemo(() => {
    const cleanQuery = query.trim().toLowerCase();
    return sets.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (!cleanQuery) return true;
      const haystack = [item.title, item.designer, item.category, ...(item.tags || []), ...(item.pieces || [])]
        .join(' ')
        .toLowerCase();
      return cleanQuery.split(/\s+/).every((term) => haystack.includes(term));
    });
  }, [sets, category, query]);

  const selectedSet = selectedId ? sets.find((item) => item.id === selectedId) || null : null;

  const openPost = useCallback(() => {
    setSelectedId(null);
    setPostOpen(true);
  }, []);

  const closeDetail = useCallback(() => setSelectedId(null), []);

  const handlePosted = useCallback(
    (newSet) => {
      setSets((prev) => [newSet, ...prev.filter((item) => item.id !== newSet.id)]);
      setCategory('All');
      setQuery('');
      setPostOpen(false);
      setSelectedId(newSet.id);
      showToast('Your set is live in the library.', 'success');
    },
    [showToast],
  );

  const likeSet = useCallback(
    async (id) => {
      if (likedIds.includes(id)) {
        showToast('You already liked this set.', 'info');
        return;
      }
      if (likingRef.current.has(id)) return;
      likingRef.current.add(id);

      try {
        const response = await fetch(`/api/sets/${encodeURIComponent(id)}/like`, { method: 'POST' });
        let payload = {};
        try {
          payload = await response.json();
        } catch {
          // No JSON body.
        }
        if (!response.ok) throw new Error(payload.error || 'Could not save your like.');

        setSets((prev) => prev.map((item) => (item.id === id ? { ...item, likes: payload.likes } : item)));
        setLikedIds((prev) => {
          if (prev.includes(id)) return prev;
          const next = [...prev, id];
          try {
            window.localStorage.setItem(LIKED_KEY, JSON.stringify(next));
          } catch {
            // Likes still work for this visit when storage is blocked.
          }
          return next;
        });
        showToast('Saved to your liked sets.', 'success');
      } catch (error) {
        showToast(error.message || 'Could not save your like. Try again.', 'error');
      } finally {
        likingRef.current.delete(id);
      }
    },
    [likedIds, showToast],
  );

  function clearFilters() {
    setCategory('All');
    setQuery('');
    searchRef.current?.focus();
  }

  const hasModal = postOpen || Boolean(selectedSet);

  return (
    <div className={`app ${hasModal ? 'has-modal' : ''}`}>
      <a className="skip-link" href="#library">
        Skip to the library
      </a>

      <header className="site-header">
        <div className="container header-inner">
          <Brand />
          <nav className="site-nav" aria-label="Main navigation">
            <a href="#library">Library</a>
            <a href="#how">How it works</a>
          </nav>
          <div className="header-actions">
            <button type="button" className="btn btn-dark btn-sm" onClick={openPost}>
              <Plus size={16} /> Post a set
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* ----------------------------- Hero ----------------------------- */}
        <section className="hero" id="top">
          <div className="container hero-grid">
            <div className="hero-copy">
              <p className="eyebrow">
                <span className="eyebrow-rule" aria-hidden="true" /> The open 3D wardrobe
              </p>
              <h1>
                Clothes worth <em>circling.</em>
              </h1>
              <p className="hero-lede">
                VESTRA is a living library of 3D clothing sets. Post your look as a single GLB file, let people orbit
                every seam, and see how it moves in the round.
              </p>
              <div className="hero-actions">
                <button type="button" className="btn btn-primary btn-lg" onClick={openPost}>
                  <Upload size={18} /> Post your set
                </button>
                <a className="text-link" href="#library">
                  Explore the library <ArrowDown size={16} />
                </a>
              </div>

              <dl className="hero-stats" aria-label="Library statistics">
                <div>
                  <dt>Sets on show</dt>
                  <dd>{loading ? '··' : pad2(sets.length)}</dd>
                </div>
                <div>
                  <dt>Designers</dt>
                  <dd>{loading ? '··' : pad2(designerCount)}</dd>
                </div>
                <div>
                  <dt>Hearts given</dt>
                  <dd>{loading ? '··' : formatCount(totalLikes)}</dd>
                </div>
              </dl>
            </div>

            <div className="hero-stage-wrap">
              {featured ? (
                <>
                  <div className="hero-stage" style={paletteBackground(featured.palette, 1.05)}>
                    <div className="hero-arch" aria-hidden="true" />
                    <div className="stage-top">
                      <span className="pill pill-light">
                        <span className="live-dot is-live" /> Featured set
                      </span>
                      <div className="stage-top-right">
                        <span className="stage-format">GLB · {formatBytes(featured.fileSize)}</span>
                        <span className="stage-orbit-note">Drag to orbit</span>
                      </div>
                    </div>

                    <div className="hero-model">
                      <ModelStage
                        src={featured.modelUrl}
                        alt={`Interactive 3D model of ${featured.title} by ${featured.designer}`}
                        interactive
                        autoRotate
                        exposure={1.28}
                        cameraOrbit="24deg 78deg 112%"
                        rotationPerSecond="9deg"
                        loading="eager"
                      />
                    </div>

                    <div className="stage-bottom">
                      <div className="stage-caption">
                        <p className="stage-index">Look {pad2(featuredIndex + 1)}</p>
                        <h2>{featured.title}</h2>
                        <p className="stage-designer">by {featured.designer}</p>
                      </div>
                      <div className="stage-side">
                        <span className="stage-swatches" aria-label="Colour palette">
                          {featured.palette.map((color, index) => (
                            <span key={`${color}-${index}`} style={{ background: color }} />
                          ))}
                        </span>
                        <button type="button" className="btn btn-ink btn-sm stage-cta" onClick={() => setSelectedId(featured.id)}>
                          View set <ArrowUpRight size={15} />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="spin-badge" aria-hidden="true">
                    <svg viewBox="0 0 110 110">
                      <defs>
                        <path id="badge-circle" d="M55,55 m-38,0 a38,38 0 1,1 76,0 a38,38 0 1,1 -76,0" />
                      </defs>
                      <text>
                        <textPath href="#badge-circle" startOffset="0" textLength="232" lengthAdjust="spacing">
                          DRAG TO ORBIT • 360° VIEW •
                        </textPath>
                      </text>
                      <path
                        d="M55 39c1.1 6.4 4.5 9.8 11 11-6.5 1.2-9.9 4.6-11 11-1.1-6.4-4.5-9.8-11-11 6.5-1.2 9.9-4.6 11-11Z"
                        fill="#FF5A2B"
                      />
                    </svg>
                  </div>
                </>
              ) : loading ? (
                <div className="hero-stage hero-stage-loading" aria-label="Loading featured set">
                  <div className="hero-model skeleton-block shimmer" />
                  <div className="hero-stage-fake-caption">
                    <span className="skeleton-line w-30 shimmer" />
                    <span className="skeleton-line w-60 shimmer" />
                    <span className="skeleton-line w-40 shimmer" />
                  </div>
                </div>
              ) : (
                <div className="hero-stage hero-stage-empty">
                  <span className="drop-icon">
                    <AlertCircle size={26} />
                  </span>
                  <h3>The stage is empty for now.</h3>
                  <p>{loadError || 'No sets have been posted yet. Be the first to add one.'}</p>
                  <div className="hero-empty-actions">
                    {loadError && (
                      <button type="button" className="btn btn-ink btn-sm" onClick={() => setReloadKey((key) => key + 1)}>
                        Try again
                      </button>
                    )}
                    <button type="button" className="btn btn-primary btn-sm" onClick={openPost}>
                      <Upload size={15} /> Post a set
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ---------------------------- Ticker ---------------------------- */}
        <div className="ticker" aria-hidden="true">
          <div className="ticker-track">
            {[0, 1].map((copy) => (
              <div className="ticker-group" key={copy}>
                {TICKER_WORDS.map((word) => (
                  <span className="ticker-item" key={`${copy}-${word}`}>
                    {word}
                    <span className="ticker-star">✦</span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* --------------------------- Library ---------------------------- */}
        <section className="library-section" id="library">
          <div className="container">
            <div className="library-head">
              <div className="section-heading">
                <p className="eyebrow">
                  <span className="eyebrow-rule" aria-hidden="true" /> The library
                </p>
                <h2>
                  Fresh off the <em>rack.</em>
                </h2>
                <p className="section-lede">
                  New sets from the community. Open any card to orbit the look up close, then download the GLB for your
                  own work.
                </p>
              </div>

              <div className="library-search">
                <Search size={18} aria-hidden="true" />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search sets, designers, tags"
                  aria-label="Search the library"
                  autoComplete="off"
                />
                {query && (
                  <button type="button" onClick={() => setQuery('')} aria-label="Clear search">
                    <X size={16} />
                  </button>
                )}
              </div>
            </div>

            <div className="library-tools">
              <div className="filter-row" role="group" aria-label="Filter by category">
                {categories.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`filter-pill ${category === item ? 'is-active' : ''}`}
                    onClick={() => setCategory(item)}
                    aria-pressed={category === item}
                  >
                    {item}
                    {item !== 'All' && <span>{sets.filter((set) => set.category === item).length}</span>}
                  </button>
                ))}
              </div>
              <p className="result-count" aria-live="polite">
                {loading ? 'Loading sets…' : `${filteredSets.length} ${filteredSets.length === 1 ? 'set' : 'sets'}`}
              </p>
            </div>

            {loading ? (
              <div className="set-grid" aria-label="Loading sets">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div className="set-skeleton" key={index}>
                    <div className="skeleton-media shimmer" />
                    <div className="skeleton-line w-35 shimmer" />
                    <div className="skeleton-line w-70 shimmer" />
                    <div className="skeleton-line w-45 shimmer" />
                  </div>
                ))}
              </div>
            ) : loadError ? (
              <div className="state-panel">
                <span className="state-icon">
                  <AlertCircle size={24} />
                </span>
                <h3>The library is taking a breather.</h3>
                <p>{loadError}</p>
                <button type="button" className="btn btn-ink" onClick={() => setReloadKey((key) => key + 1)}>
                  Try again
                </button>
              </div>
            ) : filteredSets.length === 0 ? (
              <div className="state-panel">
                <span className="state-icon">
                  <Search size={24} />
                </span>
                <h3>No sets match that search.</h3>
                <p>Try a different word, or clear the filters to see the whole wardrobe.</p>
                <button type="button" className="btn btn-ink" onClick={clearFilters}>
                  Clear filters
                </button>
              </div>
            ) : (
              <div className="set-grid">
                {filteredSets.map((item, index) => (
                  <SetCard
                    key={item.id}
                    set={item}
                    index={index}
                    liked={likedIds.includes(item.id)}
                    onOpen={setSelectedId}
                    onLike={likeSet}
                  />
                ))}
              </div>
            )}

            <div className="library-foot">
              <p>
                <Sparkles size={16} /> Your set can be the next one on this wall.
              </p>
              <button type="button" className="text-link" onClick={openPost}>
                Post a set <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </section>

        {/* ------------------------- How it works ------------------------- */}
        <section className="how-section" id="how">
          <div className="container">
            <div className="how-card">
              <div className="how-head">
                <div>
                  <p className="eyebrow eyebrow-light">
                    <span className="eyebrow-rule" aria-hidden="true" /> How it works
                  </p>
                  <h2>
                    From file to <em>front row</em> in three steps.
                  </h2>
                </div>
                <p className="how-lede">
                  No render farm, no complicated setup. Export your clothing set once, then let the library do the
                  turning.
                </p>
              </div>

              <ol className="how-steps">
                <li className="how-step">
                  <span className="step-num">01</span>
                  <h3>Export one .GLB</h3>
                  <p>Save your clothing set as a binary glTF file under 30 MB. Keep the pieces together in a single scene.</p>
                </li>
                <li className="how-step">
                  <span className="step-num">02</span>
                  <h3>Give it a story</h3>
                  <p>Add a title, the pieces, a short note and a three-colour palette. Your card appears the moment you publish.</p>
                </li>
                <li className="how-step">
                  <span className="step-num">03</span>
                  <h3>Let people orbit</h3>
                  <p>Visitors spin the set from every angle, leave a heart and download the GLB for their own projects.</p>
                </li>
              </ol>

              <div className="how-cta">
                <button type="button" className="btn btn-accent btn-lg" onClick={openPost}>
                  <Upload size={18} /> Post your set
                </button>
                <span>Free to post · .GLB only · up to 30 MB</span>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div className="footer-brand">
            <Brand />
            <p>A living wardrobe of 3D clothing sets. Post it, spin it, share it.</p>
          </div>
          <div className="footer-links">
            <a href="#library">Library</a>
            <a href="#how">How it works</a>
            <button type="button" onClick={openPost}>
              Post a set
            </button>
          </div>
          <div className="footer-copy">
            <span>© {new Date().getFullYear()} VESTRA</span>
            <span>Made for people who make things to wear.</span>
          </div>
        </div>
      </footer>

      {/* ---------------------------- Modals ---------------------------- */}
      {selectedSet && (
        <DetailModal
          set={selectedSet}
          liked={likedIds.includes(selectedSet.id)}
          onClose={closeDetail}
          onLike={likeSet}
        />
      )}
      {postOpen && <PostModal onClose={() => setPostOpen(false)} onPosted={handlePosted} />}

      {/* ----------------------------- Toast ----------------------------- */}
      {toast && (
        <div
          className={`toast ${toast.tone === 'error' ? 'is-error' : toast.tone === 'info' ? 'is-info' : ''}`}
          role="status"
          aria-live="polite"
          key={toast.key}
        >
          {toast.tone === 'error' ? (
            <AlertCircle size={18} />
          ) : toast.tone === 'info' ? (
            <Sparkles size={18} />
          ) : (
            <CheckCircle2 size={18} />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
