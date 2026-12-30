// Lucide line icons as inline SVG strings: one size, one stroke.
import { Play, ClipboardCheck, Save, Volume2, VolumeX, RotateCcw, FileDown, FileUp, ChevronDown, ChevronRight, Check, CircleDashed, Pencil, Trash2, Eye, Upload, PanelLeft, Keyboard, FlaskConical, FileText, Copy, Maximize2, Minimize2, ZoomIn, ZoomOut, Lightbulb, ArrowRight, Share2, Cpu, CloudSun, Rocket, Atom, Gauge, BookOpen, Image, Languages, History, Sparkles, Info, FilePlus, Files, Terminal, CircleAlert, Command, X, Download, ArrowLeft, Search, PanelBottom, FolderPlus, FileCode, TriangleAlert, Eraser, Folder, Braces, ChartLine, FileType } from 'lucide';

const SET = { Play, ClipboardCheck, Save, Volume2, VolumeX, RotateCcw, FileDown, FileUp, ChevronDown, ChevronRight, Check, CircleDashed, Pencil, Trash2, Eye, Upload, PanelLeft, Keyboard, FlaskConical, FileText, Copy, Maximize2, Minimize2, ZoomIn, ZoomOut, Lightbulb, ArrowRight, Share2, Cpu, CloudSun, Rocket, Atom, Gauge, BookOpen, Image, Languages, History, Sparkles, Info, FilePlus, Files, Terminal, CircleAlert, Command, X, Download, ArrowLeft, Search, PanelBottom, FolderPlus, FileCode, TriangleAlert, Eraser, Folder, Braces, ChartLine, FileType };
const attr = o => Object.entries(o).map(([k, v]) => `${k}="${v}"`).join(' ');
export function icon(name, size = 16) {
  const node = SET[name];
  if (!node) return '';
  return `<svg class="ic" xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${node.map(([t, a]) => `<${t} ${attr(a)}/>`).join('')}</svg>`;
}
