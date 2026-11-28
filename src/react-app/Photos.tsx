import { useEffect, useRef, useState } from 'react';

type Photo = { id: string };
const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

function ActionIcon({ type }: { type: 'camera' | 'upload' }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{type === 'camera' ? <><path d="M4 7h3l1.5-2h7L17 7h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="3.5"/></> : <><path d="M12 16V3m-5 5 5-5 5 5"/><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></>}</svg>;
}

async function resizeForUpload(file: File, longestEdge: number, quality: number, suffix: string): Promise<File> {
  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, longestEdge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
    const name = file.name.replace(/\.[^.]+$/, '') || 'photo';
    return blob && blob.size <= 8_000_000 ? new File([blob], `${name}-${suffix}.jpg`, { type: 'image/jpeg', lastModified: file.lastModified }) : file;
  } catch { return file; }
  finally { bitmap?.close(); }
}

export default function Photos() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [galleryFailed, setGalleryFailed] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [message, setMessage] = useState('');
  const [uploaderName, setUploaderName] = useState('');
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState({ current: 0, total: 0 });
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [captured, setCaptured] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraRequest = useRef(0);

  async function loadPhotos() {
    try {
      const response = await fetch('/api/photos');
      if (!response.ok) throw new Error();
      setPhotos(await response.json());
      setGalleryFailed(false);
    } catch { setGalleryFailed(true); }
  }
  useEffect(() => { void loadPhotos(); }, []);
  useEffect(() => () => { cameraRequest.current++; streamRef.current?.getTracks().forEach(track => track.stop()); }, []);
  useEffect(() => {
    if (videoRef.current && cameraStream && !captured) { videoRef.current.srcObject = cameraStream; void videoRef.current.play().catch(() => setCameraError('Could not start the camera preview.')); }
  }, [cameraStream, captured]);
  useEffect(() => {
    if (!captured) { setPreview(''); return; }
    const url = URL.createObjectURL(captured);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [captured]);

  function stopCamera() {
    cameraRequest.current++;
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    setCameraStream(null);
  }
  function closeCamera() { stopCamera(); setCameraOpen(false); setCaptured(null); setCameraError(''); }
  async function startCamera() {
    stopCamera();
    const request = cameraRequest.current;
    setCameraOpen(true); setCaptured(null); setCameraError(''); setMessage('');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error();
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      if (request !== cameraRequest.current) { stream.getTracks().forEach(track => track.stop()); return; }
      streamRef.current = stream;
      setCameraStream(stream);
    } catch { if (request === cameraRequest.current) { stopCamera(); setCameraError('Camera unavailable. Check camera permission or use Add Photos.'); } }
  }
  async function capture() {
    setCameraError('');
    const request = cameraRequest.current;
    const video = videoRef.current;
    if (!video?.videoWidth || !video.videoHeight) { setCameraError('The camera is not ready yet. Please try again.'); return; }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth; canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    if (!context) { setCameraError('Could not capture the photo. Please try again.'); return; }
    context.drawImage(video, 0, 0);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    if (request !== cameraRequest.current) return;
    if (!blob) { setCameraError('Could not capture the photo. Please try again.'); return; }
    if (blob.size > 8_000_000) { setCameraError('This photo is over 8 MB. Please try again or use Add Photos.'); return; }
    setCaptured(new File([blob], `wedding-photo-${Date.now()}.jpg`, { type: 'image/jpeg' }));
    stopCamera();
  }
  function chooseFiles(selected: FileList | null) {
    if (!selected?.length) return;
    const next = Array.from(selected);
    const oversized = next.filter(file => file.size > 8_000_000);
    if (oversized.length) {
      setFiles([]);
      setMessage(oversized.length === 1 ? `${oversized[0].name} is too large. Photos must be 8 MB or less. Please choose a smaller photo.` : `${oversized.length} photos are too large. Each photo must be 8 MB or less. Please choose smaller photos.`);
      return;
    }
    if (next.length > 10 || next.some(file => !allowedTypes.includes(file.type) || file.size < 12)) {
      setFiles([]);
      setMessage('Choose up to 10 JPEG, PNG or WebP photos, each under 8 MB.'); return;
    }
    setFiles(next); setMessage('');
  }
  async function upload(selected: File[], fromCamera = false) {
    if (!selected.length || busy) return;
    setBusy(true); setMessage(''); setUploadProgress({ current: 1, total: selected.length });
    const failed: File[] = [];
    let pending = 0, visible = 0, rateLimited = false;
    for (const [index, file] of selected.entries()) {
      setUploadProgress({ current: index + 1, total: selected.length });
      try {
        const body = new FormData(); body.append('photo', file);
        body.append('uploaderName', uploaderName); body.append('caption', caption);
        const display = await resizeForUpload(file, 1600, 0.86, 'display');
        const thumbnail = await resizeForUpload(file, 560, 0.78, 'thumb');
        body.append('display', display);
        body.append('thumbnail', thumbnail);
        const response = await fetch('/api/photos', { method: 'POST', body });
        const result = await response.json();
        if (!response.ok) { if (response.status === 429) rateLimited = true; failed.push(file); continue; }
        if (result.status === 'visible') visible++; else pending++;
      } catch { failed.push(file); }
    }
    setFiles(previous => fromCamera ? [...previous, ...failed] : failed);
    const successes = visible + pending;
    setMessage([successes ? `${successes} ${successes === 1 ? 'photo' : 'photos'} uploaded${pending ? ' (some may need approval)' : ''}.` : '', failed.length ? `${failed.length} could not be uploaded. ${rateLimited ? "The upload limit was reached; please try again later." : "Please try again."}` : ''].filter(Boolean).join(' '));
    if (visible) void loadPhotos();
    setBusy(false);
  }
  return <section className="photos-page">
    <header className="page-header"><span className="eyebrow">MIKE &amp; ANNA</span><h1>Wedding photos</h1><div className="ornament" aria-hidden="true">✦ <span>✧</span> ✦</div></header>
    <p className="intro">We'd love to see your photos from the day!</p>
    <div className="photo-details">
      <input aria-label="Your name (optional)" placeholder="Your name (optional)" autoComplete="name" value={uploaderName} onChange={e => setUploaderName(e.target.value)} disabled={busy}/>
      <input aria-label="Caption or message (optional)" placeholder="Caption or message (optional)" value={caption} onChange={e => setCaption(e.target.value)} disabled={busy}/>
    </div>
    <div className="photo-actions">
      <button type="button" className="photo-action camera-action" onClick={() => void startCamera()} disabled={busy}><ActionIcon type="camera"/><span>Take Photo</span></button>
      <button type="button" className="photo-action add-action" onClick={() => inputRef.current?.click()} disabled={busy}><ActionIcon type="upload"/><span>Add Photos</span></button>
      <input ref={inputRef} className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e => { chooseFiles(e.target.files); e.target.value = ''; }}/>
    </div>
    {files.length > 0 && <div className="photo-selection"><p>{files.length === 1 ? files[0].name : `${files.length} photos selected`}</p><button type="button" onClick={() => void upload(files)} disabled={busy}><ActionIcon type="upload"/>{busy ? 'Uploading…' : `Upload ${files.length === 1 ? 'photo' : 'photos'}`}</button></div>}
    {busy && <div className="photo-progress" role="status"><p>{uploadProgress.total > 1 ? `Uploading photo ${uploadProgress.current} of ${uploadProgress.total}…` : 'Uploading your photo…'} Please keep this page open.</p><progress aria-label="Photo upload in progress" /></div>}
    {message && <p className="photo-message" role="status">{message}</p>}
    <p className="photo-hint">JPEG, PNG or WebP · up to 8 MB each · photos may be reviewed</p>
    <div className="gallery-heading"><h2>Captured with love</h2><span>✧</span></div><p className="gallery-subheading">Some of the photos shared so far:</p>
    {photos.length ? <div className="gallery">{photos.map(photo => <img key={photo.id} src={`/api/photos/${photo.id}`} alt="A guest's wedding photograph" loading="lazy"/>)}</div> : <div className="empty photo-empty"><div><ActionIcon type="camera"/></div><h2>{galleryFailed ? 'Photos are unavailable right now' : 'The story starts here'}</h2><p>{galleryFailed ? 'Please try again when you have a connection.' : 'Shared photos will appear here.'}</p></div>}
    {cameraOpen && <div className="camera-overlay" role="dialog" aria-modal="true" aria-label="Take a photo"><div className="camera-bar"><strong>Take a photo</strong><button type="button" onClick={closeCamera} aria-label="Close camera">×</button></div><div className="camera-frame">{captured && preview ? <img src={preview} alt="Your captured photo"/> : <video ref={videoRef} autoPlay playsInline muted/>}{cameraError && <p role="alert">{cameraError}</p>}</div><div className="camera-controls">{captured ? <><button type="button" onClick={() => void startCamera()}>Retake</button><button type="button" onClick={() => { const photo = captured; closeCamera(); void upload([photo], true); }}>Share photo</button></> : <button type="button" className="camera-shutter" onClick={() => void capture()} aria-label="Capture photo"><ActionIcon type="camera"/></button>}</div></div>}
  </section>;
}
