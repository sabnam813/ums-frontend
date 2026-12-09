import axios from 'axios';
import jsPDF from 'jspdf';

export const IMAGE_MAX_BYTES = 50 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const dataUrlCache = new Map();

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read this image'));
    img.src = src;
  });
}

function readAsDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read this image'));
    reader.readAsDataURL(blob);
  });
}

export async function checkImage(file) {
  if (!file || !ALLOWED_TYPES.includes(file.type)) throw new Error('Only JPEG, PNG or WebP images are accepted');
  if (file.size > IMAGE_MAX_BYTES) throw new Error('Each image must be 50 KB or less');
  const dataUrl = await readAsDataUrl(file);
  return { dataUrl, name: String(file.name || 'image').slice(0, 120) };
}

async function toJpeg(url) {
  const el = await loadImage(url);
  const canvas = document.createElement('canvas');
  canvas.width = el.width;
  canvas.height = el.height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(el, 0, 0);
  return { url: canvas.toDataURL('image/jpeg', 0.92), width: el.width, height: el.height };
}

export async function fetchImageBlob(id) {
  const res = await axios.get(`/daily-report/images/${id}`, { responseType: 'blob' });
  return res.data;
}

export async function fetchImageDataUrl(id) {
  if (dataUrlCache.has(id)) return dataUrlCache.get(id);
  const url = await readAsDataUrl(await fetchImageBlob(id));
  dataUrlCache.set(id, url);
  return url;
}

export async function downloadImage(image) {
  const blob = await fetchImageBlob(image._id);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = image.name || 'image.jpg';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadReportPdf(entry, dateLabel) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const left = 14;
  const maxW = 182;
  let y = 18;
  const need = h => {
    if (y + h > 284) {
      doc.addPage();
      y = 18;
    }
  };
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('UCA Management System: Daily Report', left, y);
  y += 9;
  doc.setFontSize(10);
  const staff = entry.user?.name ? `${entry.user.name} (${entry.user.username})` : (entry.user?.username || '');
  [['Date', dateLabel], ['Staff', staff], ['Department', entry.department || '']].forEach(([k, v]) => {
    doc.setFont('helvetica', 'bold');
    doc.text(`${k}:`, left, y);
    doc.setFont('helvetica', 'normal');
    doc.text(String(v), left + 28, y);
    y += 6;
  });
  y += 3;
  doc.setFont('helvetica', 'bold');
  doc.text('Tasks', left, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  const points = entry.points || [];
  if (!points.length) {
    doc.text('No tasks recorded', left, y);
    y += 6;
  }
  points.forEach((p, i) => {
    const lines = doc.splitTextToSize(`${i + 1}. ${p}`, maxW);
    need(lines.length * 5 + 1);
    doc.text(lines, left, y);
    y += lines.length * 5 + 1.5;
  });
  if (entry.feedback) {
    y += 4;
    need(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Feedback', left, y);
    y += 6;
    doc.setFont('helvetica', 'normal');
    const lines = doc.splitTextToSize(entry.feedback, maxW);
    lines.forEach(line => {
      need(6);
      doc.text(line, left, y);
      y += 5;
    });
  }
  const images = entry.images || [];
  if (images.length) {
    y += 6;
    need(14);
    doc.setFont('helvetica', 'bold');
    doc.text('Images', left, y);
    y += 6;
    for (const image of images) {
      try {
        const jpeg = await toJpeg(await fetchImageDataUrl(image._id));
        let w = Math.min(maxW, 120);
        let h = (w * jpeg.height) / jpeg.width;
        if (h > 130) {
          h = 130;
          w = (h * jpeg.width) / jpeg.height;
        }
        need(h + 6);
        doc.addImage(jpeg.url, 'JPEG', left, y, w, h);
        y += h + 6;
      } catch {
        need(8);
        doc.setFont('helvetica', 'normal');
        doc.text(`${image.name || 'Image'} unavailable`, left, y);
        y += 7;
      }
    }
  }
  const who = (entry.user?.username || 'report').replace(/[^\w.-]/g, '_');
  doc.save(`UMS_Daily_Report_${who}_${entry.date}.pdf`);
}
