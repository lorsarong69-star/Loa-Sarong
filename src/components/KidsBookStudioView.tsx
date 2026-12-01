import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { authFetch } from '../utils/authFetch';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookMarked,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Crop,
  Download,
  Eye,
  FolderOpen,
  ImagePlus,
  Layout,
  Loader2,
  Mic,
  Palette,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import {
  BOOK_ART_STYLES,
  BOOK_TEMPLATES,
  PAGE_LAYOUTS,
  createStarterBookProject,
  getBookArtStyle,
  getBookTemplate,
} from '../data/bookTemplates';
import type {
  BookAgeGroup,
  BookArtStyleId,
  BookCharacter,
  BookFontScale,
  BookLanguage,
  BookPage,
  BookProject,
  BookTemplateId,
  BookTrimSize,
  IllustrationReviewStatus,
  IllustrationTransform,
  PageLayoutId,
  PdfExportMode,
} from '../types/book';
import { exportBookToPdf } from '../utils/bookPdfExport';
import {
  AUTO_SAVE_DEBOUNCE_MS,
  DEFAULT_ILLUSTRATION_TRANSFORM,
  MAX_BOOK_CHARACTERS,
  MAX_BOOK_PAGES,
  MAX_BOOK_STORY_IDEA_CHARS,
  MAX_UPLOAD_ILLUSTRATION_BYTES,
  computeBookContentSignature,
  createBlankPage,
  getBookReviewSummary,
  normalizeIllustrationTransform,
  reorderBookPages,
} from '../utils/bookUtils';
import { formatFriendlySyncError } from '../utils/firestoreErrors';
import { applyTemplateToScenePrompt } from '../utils/illustrationStyleGuide';
import { BookPageRenderer } from './BookPageRenderer';
import { BookPreviewModal } from './BookPreviewModal';
import { IllustrationStyleGuideOverlay } from './IllustrationStyleGuideOverlay';

interface KidsBookStudioViewProps {
  projects: BookProject[];
  activeProject: BookProject;
  isSignedIn: boolean;
  onChangeActiveProject: (project: BookProject) => void;
  onSelectProject: (projectId: string) => void;
  onSaveProject: (project: BookProject) => Promise<void>;
  onCreateNewProject: () => void;
  onDeleteProject: (projectId: string) => Promise<void>;
  onNarrateBookInVoiceStudio: (project: BookProject) => void;
}

type LeftRailTab = 'story' | 'characters' | 'design';
type AutoSaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error';

const QUICK_STORY_STARTERS: Array<{
  label: string;
  language: BookLanguage;
  idea: string;
}> = [
  {
    label: 'Mekong Lotus Lantern (Bilingual)',
    language: 'bilingual',
    idea: 'A kind young Cambodian girl named Dara and a tiny river turtle search for a lost glowing lotus lantern before the Water Festival boat race, learning teamwork and friendship.',
  },
  {
    label: 'កូនដំរីចិត្តល្អ (Khmer)',
    language: 'khmer',
    idea: 'កូនដំរីតូចឈ្មោះ បូបូ រស់នៅជិតព្រៃត្រូពិចកម្ពុជា ចង់ជួយសត្វស្លាបស្វែងរកផ្លែស្វាយទុំ ហើយរៀនអំពីការចែករំលែក និងភាពក្លាហាន។',
  },
  {
    label: 'The Starry Kite Adventure (English)',
    language: 'english',
    idea: 'Two curious siblings build a colorful star-shaped bamboo kite that lifts them over emerald rice fields to meet friendly cloud weavers and learn patience.',
  },
  {
    label: 'Jungle ABC Animals (Bilingual)',
    language: 'bilingual',
    idea: 'A cheerful young monkey visits friendly Cambodian forest animals—an elephant, a peacock, and a gibbon—to invite everyone to a mango picnic.',
  },
];

function extractHexColors(palette: string): string[] {
  const matches = palette.match(/#[0-9a-fA-F]{3,6}\b/g);
  return matches ? matches.slice(0, 5) : ['#2563EB', '#FACC15', '#10B981'];
}

export function KidsBookStudioView({
  projects,
  activeProject,
  isSignedIn,
  onChangeActiveProject,
  onSelectProject,
  onSaveProject,
  onCreateNewProject,
  onDeleteProject,
  onNarrateBookInVoiceStudio,
}: KidsBookStudioViewProps) {
  const [leftTab, setLeftTab] = useState<LeftRailTab>('story');
  const [selectedPageIndex, setSelectedPageIndex] = useState<number>(0);
  const [pageCountOption, setPageCountOption] = useState<number>(6);
  const [autoIllustrateFirstPages, setAutoIllustrateFirstPages] = useState<boolean>(true);

  const [isGeneratingStory, setIsGeneratingStory] = useState<boolean>(false);
  const [illustratingPageId, setIllustratingPageId] = useState<string | null>(null);
  const [batchIllustrateStatus, setBatchIllustrateStatus] = useState<string | null>(null);
  const [autoSaveStatus, setAutoSaveStatus] = useState<AutoSaveStatus>('idle');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showPreviewModal, setShowPreviewModal] = useState<boolean>(false);
  const [showStyleGuide, setShowStyleGuide] = useState<boolean>(false);
  const [showProjectsDrawer, setShowProjectsDrawer] = useState<boolean>(false);
  const [exportingMode, setExportingMode] = useState<PdfExportMode | null>(null);
  const [exportProgress, setExportProgress] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [artImprovementNote, setArtImprovementNote] = useState<string>('');

  const imageUploadRef = useRef<HTMLInputElement | null>(null);

  // Auto-save orchestration refs (prevent stale closures, overlapping writes, and snapshot loops)
  const lastSavedSigByIdRef = useRef<Map<string, string>>(new Map());
  const pendingProjectRef = useRef<BookProject | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const isSavingRef = useRef<boolean>(false);
  const queuedFlushRef = useRef<BookProject | null>(null);
  const isMountedRef = useRef<boolean>(true);
  const hasLocalEditSessionRef = useRef<boolean>(false);
  const onSaveProjectRef = useRef(onSaveProject);
  onSaveProjectRef.current = onSaveProject;
  const activeProjectRef = useRef(activeProject);
  activeProjectRef.current = activeProject;
  const prevSignedInRef = useRef<boolean>(isSignedIn);

  const isSaving = autoSaveStatus === 'saving';

  const safePageIndex = Math.min(
    Math.max(0, selectedPageIndex),
    Math.max(0, activeProject.pages.length - 1),
  );
  const currentPage = activeProject.pages[safePageIndex] ?? activeProject.pages[0];
  const currentTransform = normalizeIllustrationTransform(currentPage?.illustrationTransform);
  const currentReviewStatus: IllustrationReviewStatus =
    currentPage?.illustrationReviewStatus || 'draft';

  const missingIllustrationsCount = useMemo(
    () =>
      activeProject.pages.filter(
        (p) => p.layout !== 'text-only' && !p.illustrationDataUrl,
      ).length,
    [activeProject.pages],
  );

  const reviewSummary = useMemo(
    () => getBookReviewSummary(activeProject.pages),
    [activeProject.pages],
  );

  // Record hydrated signatures passively so initial loads and remote snapshots never trigger auto-save loops
  useEffect(() => {
    if (pendingProjectRef.current?.id === activeProject.id || isSavingRef.current) {
      return;
    }
    lastSavedSigByIdRef.current.set(
      activeProject.id,
      computeBookContentSignature(activeProject),
    );
  }, [activeProject]);

  // Reset status badge when switching between book projects
  useEffect(() => {
    if (!pendingProjectRef.current || pendingProjectRef.current.id !== activeProject.id) {
      setAutoSaveStatus('idle');
    }
  }, [activeProject.id]);

  const persistProject = useCallback(
    async (projectToSave: BookProject, options?: { manual?: boolean }) => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (pendingProjectRef.current?.id === projectToSave.id) {
        pendingProjectRef.current = null;
      }

      const targetSig = computeBookContentSignature(projectToSave);
      const lastSavedSig = lastSavedSigByIdRef.current.get(projectToSave.id);
      if (!options?.manual && lastSavedSig === targetSig) {
        if (isMountedRef.current && activeProjectRef.current.id === projectToSave.id) {
          setAutoSaveStatus('saved');
        }
        return;
      }

      if (isSavingRef.current) {
        queuedFlushRef.current = projectToSave;
        return;
      }

      isSavingRef.current = true;
      if (isMountedRef.current && activeProjectRef.current.id === projectToSave.id) {
        setAutoSaveStatus('saving');
        if (options?.manual) {
          setErrorMessage(null);
        }
      }

      try {
        await onSaveProjectRef.current(projectToSave);
        lastSavedSigByIdRef.current.set(projectToSave.id, targetSig);
        if (isMountedRef.current && activeProjectRef.current.id === projectToSave.id) {
          const hasNewerPending =
            pendingProjectRef.current !== null &&
            pendingProjectRef.current.id === projectToSave.id &&
            computeBookContentSignature(pendingProjectRef.current) !== targetSig;
          setAutoSaveStatus(hasNewerPending ? 'pending' : 'saved');
          setErrorMessage(null);
        }
      } catch (err) {
        if (isMountedRef.current && activeProjectRef.current.id === projectToSave.id) {
          setAutoSaveStatus('error');
          setErrorMessage(formatFriendlySyncError(err));
        }
      } finally {
        isSavingRef.current = false;
        const queued = queuedFlushRef.current;
        queuedFlushRef.current = null;
        if (queued) {
          const queuedSig = computeBookContentSignature(queued);
          if (lastSavedSigByIdRef.current.get(queued.id) !== queuedSig) {
            void persistProject(queued);
          }
        }
      }
    },
    [],
  );

  const scheduleAutoSave = useCallback(
    (nextProject: BookProject) => {
      hasLocalEditSessionRef.current = true;
      pendingProjectRef.current = nextProject;
      setAutoSaveStatus('pending');

      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        const toSave = pendingProjectRef.current;
        if (!toSave) return;
        pendingProjectRef.current = null;
        void persistProject(toSave);
      }, AUTO_SAVE_DEBOUNCE_MS);
    },
    [persistProject],
  );

  const flushPendingSaveNow = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const pending = pendingProjectRef.current;
    if (pending) {
      pendingProjectRef.current = null;
      void persistProject(pending);
    }
  }, [persistProject]);

  // If user signs in after editing locally, sync active book to Firestore automatically
  useEffect(() => {
    const wasSignedIn = prevSignedInRef.current;
    prevSignedInRef.current = isSignedIn;
    if (!wasSignedIn && isSignedIn && hasLocalEditSessionRef.current) {
      void persistProject(activeProjectRef.current, { manual: true });
    }
  }, [isSignedIn, persistProject]);

  // Flush any pending debounced edits when leaving the Kids' Book Studio view
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      const pending = pendingProjectRef.current;
      if (pending) {
        pendingProjectRef.current = null;
        const sig = computeBookContentSignature(pending);
        if (lastSavedSigByIdRef.current.get(pending.id) !== sig) {
          lastSavedSigByIdRef.current.set(pending.id, sig);
          void onSaveProjectRef.current(pending).catch(() => {
            // Local draft already persisted; cloud retry happens on next edit
          });
        }
      }
    };
  }, []);

  const updateProject = (patch: Partial<BookProject>) => {
    const nextProject: BookProject = {
      ...activeProject,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    scheduleAutoSave(nextProject);
    onChangeActiveProject(nextProject);
  };

  const updateCurrentPage = (patch: Partial<BookPage>) => {
    if (!currentPage) return;
    const nextPages = activeProject.pages.map((p, idx) =>
      idx === safePageIndex ? { ...p, ...patch } : p,
    );
    updateProject({ pages: nextPages });
  };

  const updateCurrentPageTransform = (patch: Partial<IllustrationTransform>) => {
    if (!currentPage) return;
    const nextTransform = normalizeIllustrationTransform({
      ...normalizeIllustrationTransform(currentPage.illustrationTransform),
      ...patch,
    });
    updateCurrentPage({ illustrationTransform: nextTransform });
  };

  const handleUpdatePageReviewStatus = (
    pageId: string,
    status: IllustrationReviewStatus,
  ) => {
    const nextPages = activeProject.pages.map((p) =>
      p.id === pageId ? { ...p, illustrationReviewStatus: status } : p,
    );
    updateProject({ pages: nextPages });
  };

  const handleSaveNow = async () => {
    const snapshot: BookProject = {
      ...activeProject,
      updatedAt: new Date().toISOString(),
    };
    await persistProject(snapshot, { manual: true });
  };

  const generateIllustrationForPage = async (
    projectSnapshot: BookProject,
    page: BookPage,
  ): Promise<string> => {
    const res = await authFetch('/api/books/generate-illustration', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scenePrompt: page.illustrationPrompt || page.text || page.title,
        pageText: page.text,
        pageLayout: page.layout,
        trimSize: projectSnapshot.trimSize,
        artStyle: projectSnapshot.artStyle,
        sceneMood: page.sceneMood,
        pageTitle: page.title,
        characters: projectSnapshot.characters,
        featuredCharacterIds: page.featuredCharacterIds,
      }),
    });

    const payload = (await res.json().catch(() => ({}))) as {
      dataUrl?: string;
      error?: string;
    };

    if (!res.ok || !payload.dataUrl) {
      throw new Error(payload.error || 'Could not generate illustration for this page.');
    }
    return payload.dataUrl;
  };

  const handleGenerateStory = async () => {
    if (isGeneratingStory || illustratingPageId) return;
    const idea = activeProject.storyIdea.trim();
    if (idea.length < 4) {
      setErrorMessage('Please describe your children’s story idea first.');
      return;
    }

    setErrorMessage(null);
    setIsGeneratingStory(true);
    setBatchIllustrateStatus(null);

    try {
      const res = await authFetch('/api/books/generate-story', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idea,
          language: activeProject.language,
          ageGroup: activeProject.ageGroup,
          pageCount: pageCountOption,
          artStyle: activeProject.artStyle,
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        title?: string;
        subtitle?: string;
        moral?: string;
        characters?: BookCharacter[];
        pages?: BookPage[];
        error?: string;
      };

      if (!res.ok || !payload.pages?.length) {
        throw new Error(payload.error || 'Story generation failed. Please try again.');
      }

      const now = new Date().toISOString();
      let generatedProject: BookProject = {
        ...activeProject,
        title: payload.title || activeProject.title,
        subtitle: payload.subtitle || '',
        moral: payload.moral || '',
        characters: payload.characters || [],
        pages: payload.pages,
        updatedAt: now,
      };

      onChangeActiveProject(generatedProject);
      setSelectedPageIndex(0);
      await persistProject(generatedProject, { manual: true });

      // Automatically generate consistent AI cover + first story illustration on Free Tier
      if (autoIllustrateFirstPages && generatedProject.pages.length > 0) {
        const targets = generatedProject.pages
          .filter((p) => p.layout !== 'text-only')
          .slice(0, 2);

        for (let i = 0; i < targets.length; i++) {
          const targetPage = targets[i];
          setIllustratingPageId(targetPage.id);
          setBatchIllustrateStatus(
            `Illustrating page ${i + 1} of ${targets.length} with consistent characters...`,
          );
          try {
            const dataUrl = await generateIllustrationForPage(generatedProject, targetPage);
            generatedProject = {
              ...generatedProject,
              pages: generatedProject.pages.map((p) =>
                p.id === targetPage.id
                  ? {
                      ...p,
                      illustrationDataUrl: dataUrl,
                      illustrationSource: 'ai',
                      illustrationTransform: { ...DEFAULT_ILLUSTRATION_TRANSFORM },
                      illustrationReviewStatus: 'draft',
                    }
                  : p,
              ),
              updatedAt: new Date().toISOString(),
            };
            onChangeActiveProject(generatedProject);
            await persistProject(generatedProject, { manual: true });
          } catch {
            // Keep generated text intact even if one illustration hits transient rate limit
            break;
          }
        }
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to generate story right now.',
      );
    } finally {
      setIsGeneratingStory(false);
      setIllustratingPageId(null);
      setBatchIllustrateStatus(null);
    }
  };

  const handleGenerateCurrentPageArt = async () => {
    if (!currentPage || illustratingPageId || isGeneratingStory) return;
    setErrorMessage(null);
    setIllustratingPageId(currentPage.id);
    try {
      const dataUrl = await generateIllustrationForPage(activeProject, currentPage);
      const updatedProject: BookProject = {
        ...activeProject,
        pages: activeProject.pages.map((p) =>
          p.id === currentPage.id
            ? {
                ...p,
                illustrationDataUrl: dataUrl,
                illustrationSource: 'ai',
                illustrationTransform: { ...DEFAULT_ILLUSTRATION_TRANSFORM },
                illustrationReviewStatus: 'draft',
              }
            : p,
        ),
        updatedAt: new Date().toISOString(),
      };
      onChangeActiveProject(updatedProject);
      await persistProject(updatedProject, { manual: true });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not generate illustration.',
      );
    } finally {
      setIllustratingPageId(null);
    }
  };

  const handleImproveCurrentPageArt = async (feedbackOverride?: string) => {
    if (!currentPage || illustratingPageId || isGeneratingStory) return;
    const feedback = (feedbackOverride ?? artImprovementNote).trim();
    if (!feedback) {
      setErrorMessage('Enter a brief improvement note (e.g., warmer sunset lighting or closer character framing).');
      return;
    }

    setErrorMessage(null);
    setIllustratingPageId(currentPage.id);
    try {
      const res = await authFetch('/api/books/improve-illustration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenePrompt: currentPage.illustrationPrompt || currentPage.text || currentPage.title,
          pageText: currentPage.text,
          pageLayout: currentPage.layout,
          trimSize: activeProject.trimSize,
          artStyle: activeProject.artStyle,
          sceneMood: currentPage.sceneMood,
          pageTitle: currentPage.title,
          characters: activeProject.characters,
          featuredCharacterIds: currentPage.featuredCharacterIds,
          improvementFeedback: feedback,
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        dataUrl?: string;
        error?: string;
      };

      if (!res.ok || !payload.dataUrl) {
        throw new Error(payload.error || 'Could not refine this illustration.');
      }

      const updatedProject: BookProject = {
        ...activeProject,
        pages: activeProject.pages.map((p) =>
          p.id === currentPage.id
            ? {
                ...p,
                illustrationDataUrl: payload.dataUrl!,
                illustrationSource: 'ai',
                illustrationTransform: { ...DEFAULT_ILLUSTRATION_TRANSFORM },
                illustrationReviewStatus: 'draft',
              }
            : p,
        ),
        updatedAt: new Date().toISOString(),
      };
      onChangeActiveProject(updatedProject);
      setArtImprovementNote('');
      await persistProject(updatedProject, { manual: true });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not improve illustration right now.',
      );
    } finally {
      setIllustratingPageId(null);
    }
  };

  const handleIllustrateMissingPages = async () => {
    if (illustratingPageId || isGeneratingStory) return;
    const targets = activeProject.pages.filter(
      (p) => p.layout !== 'text-only' && !p.illustrationDataUrl,
    );
    if (targets.length === 0) return;

    setErrorMessage(null);
    let working = activeProject;
    for (let i = 0; i < targets.length; i++) {
      const target = targets[i];
      setIllustratingPageId(target.id);
      setBatchIllustrateStatus(`Illustrating ${i + 1} of ${targets.length}...`);
      try {
        const dataUrl = await generateIllustrationForPage(working, target);
        working = {
          ...working,
          pages: working.pages.map((p) =>
            p.id === target.id
              ? {
                  ...p,
                  illustrationDataUrl: dataUrl,
                  illustrationSource: 'ai',
                  illustrationTransform: { ...DEFAULT_ILLUSTRATION_TRANSFORM },
                  illustrationReviewStatus: 'draft',
                }
              : p,
          ),
          updatedAt: new Date().toISOString(),
        };
        onChangeActiveProject(working);
        await persistProject(working, { manual: true });
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Stopped batch illustration due to an API error.',
        );
        break;
      }
    }
    setIllustratingPageId(null);
    setBatchIllustrateStatus(null);
  };

  const handleUploadPageImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !currentPage) return;

    const validTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
    if (!validTypes.includes(file.type.toLowerCase())) {
      setErrorMessage('Please upload a PNG, JPG, WebP, or SVG illustration.');
      return;
    }
    if (file.size > MAX_UPLOAD_ILLUSTRATION_BYTES) {
      setErrorMessage('Uploaded illustration must be 12 MB or smaller.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      setErrorMessage(null);
      updateCurrentPage({
        illustrationDataUrl: dataUrl,
        illustrationSource: 'upload',
        illustrationTransform: { ...DEFAULT_ILLUSTRATION_TRANSFORM },
        illustrationReviewStatus: 'draft',
      });
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveIllustration = () => {
    updateCurrentPage({
      illustrationDataUrl: '',
      illustrationSource: 'none',
      illustrationTransform: { ...DEFAULT_ILLUSTRATION_TRANSFORM },
      illustrationReviewStatus: 'draft',
    });
  };

  const handleAddPage = () => {
    if (activeProject.pages.length >= MAX_BOOK_PAGES) {
      setErrorMessage(`Books can contain up to ${MAX_BOOK_PAGES} pages.`);
      return;
    }
    const newPage = createBlankPage(
      activeProject.pages.length + 1,
      activeProject.language,
      'image-top',
    );
    newPage.featuredCharacterIds = activeProject.characters.slice(0, 2).map((c) => c.id);
    const nextPages = [...activeProject.pages, newPage];
    updateProject({ pages: nextPages });
    setSelectedPageIndex(nextPages.length - 1);
  };

  const handleDuplicatePage = () => {
    if (!currentPage || activeProject.pages.length >= MAX_BOOK_PAGES) return;
    const copy: BookPage = {
      ...currentPage,
      id: `page-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      layout: currentPage.layout === 'cover' ? 'image-top' : currentPage.layout,
    };
    const nextPages = [...activeProject.pages];
    nextPages.splice(safePageIndex + 1, 0, copy);
    updateProject({ pages: nextPages });
    setSelectedPageIndex(safePageIndex + 1);
  };

  const handleDeletePage = (idxToDelete: number) => {
    if (activeProject.pages.length <= 1) {
      setErrorMessage('A book needs at least one page.');
      return;
    }
    const nextPages = activeProject.pages.filter((_, idx) => idx !== idxToDelete);
    updateProject({ pages: nextPages });
    setSelectedPageIndex(Math.max(0, Math.min(idxToDelete, nextPages.length - 1)));
  };

  const handleMovePage = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= activeProject.pages.length || fromIdx === toIdx) return;
    const reordered = reorderBookPages(activeProject.pages, fromIdx, toIdx);
    updateProject({ pages: reordered });
    setSelectedPageIndex(toIdx);
  };

  const handleAddCharacter = () => {
    if (activeProject.characters.length >= MAX_BOOK_CHARACTERS) {
      setErrorMessage(`You can define up to ${MAX_BOOK_CHARACTERS} recurring characters per book.`);
      return;
    }
    const nextChar: BookCharacter = {
      id: `char-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: `New Friend ${activeProject.characters.length + 1}`,
      role: 'Supporting Friend',
      appearance: 'Cheerful storybook character with warm smiling eyes',
      outfit: 'Bright teal jacket (#0D9488) and golden sun hat (#FACC15)',
      colorPalette: '#0D9488, #FACC15, #FEF3C7',
      personality: 'Playful and helpful',
    };
    updateProject({ characters: [...activeProject.characters, nextChar] });
  };

  const handleUpdateCharacter = (charId: string, patch: Partial<BookCharacter>) => {
    updateProject({
      characters: activeProject.characters.map((c) =>
        c.id === charId ? { ...c, ...patch } : c,
      ),
    });
  };

  const handleRemoveCharacter = (charId: string) => {
    updateProject({
      characters: activeProject.characters.filter((c) => c.id !== charId),
      pages: activeProject.pages.map((p) => ({
        ...p,
        featuredCharacterIds: p.featuredCharacterIds.filter((id) => id !== charId),
      })),
    });
  };

  const handleToggleFeaturedCharacter = (charId: string) => {
    if (!currentPage) return;
    const exists = currentPage.featuredCharacterIds.includes(charId);
    const nextIds = exists
      ? currentPage.featuredCharacterIds.filter((id) => id !== charId)
      : [...currentPage.featuredCharacterIds, charId];
    updateCurrentPage({ featuredCharacterIds: nextIds });
  };

  const handleExportPdf = async (mode: PdfExportMode) => {
    if (exportingMode) return;
    setErrorMessage(null);
    setExportingMode(mode);
    setExportProgress('Preparing pages...');
    try {
      const filename = await exportBookToPdf(activeProject, mode, (curr, total) => {
        setExportProgress(`Rendering ${curr}/${total}...`);
      });
      setSavedNotice(`Downloaded ${filename}`);
      window.setTimeout(() => setSavedNotice(null), 3500);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'PDF export failed. Please try again.',
      );
    } finally {
      setExportingMode(null);
      setExportProgress(null);
    }
  };

  const activeTemplate = getBookTemplate(activeProject.templateId);
  const activeArtStyleSpec = getBookArtStyle(activeProject.artStyle);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 sm:py-5 space-y-4">
      <input
        ref={imageUploadRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        onChange={handleUploadPageImage}
        className="hidden"
      />

      {/* Top Book Studio Command Bar */}
      <section
        aria-label="Kids book project actions"
        className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200/80 flex items-center justify-center shrink-0">
            <BookOpen className="w-4 h-4 text-blue-700" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1 max-w-md">
            <label htmlFor="book-title-inline" className="sr-only">
              Book title
            </label>
            <input
              id="book-title-inline"
              type="text"
              value={activeProject.title}
              onChange={(e) => updateProject({ title: e.target.value })}
              className="w-full text-sm sm:text-base font-bold text-slate-900 font-khmer bg-transparent border-b border-transparent hover:border-slate-200 focus:border-blue-600 focus:outline-none truncate py-0.5"
              placeholder="Enter book title..."
            />
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 mt-0.5">
              <span>{activeProject.pages.length} pages</span>
              <span>·</span>
              <span>{activeTemplate.name}</span>
              <span>·</span>
              <span
                data-testid="book-review-summary"
                className={
                  reviewSummary.isReadyToPublish ? 'font-medium text-emerald-700' : 'text-slate-600'
                }
              >
                {reviewSummary.approvedCount}/{reviewSummary.totalIllustrated} art approved
              </span>
              <span>·</span>
              <span className="font-medium text-emerald-700">Gemini Free Tier</span>
              {autoSaveStatus !== 'idle' && (
                <>
                  <span>·</span>
                  <span
                    data-testid="book-autosave-status"
                    aria-live="polite"
                    className={`inline-flex items-center gap-1 font-medium ${
                      autoSaveStatus === 'error'
                        ? 'text-red-600'
                        : autoSaveStatus === 'pending'
                          ? 'text-amber-700'
                          : 'text-blue-700'
                    }`}
                  >
                    {autoSaveStatus === 'saving' && (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                        <span>Saving...</span>
                      </>
                    )}
                    {autoSaveStatus === 'pending' && <span>Unsaved changes...</span>}
                    {autoSaveStatus === 'saved' && (
                      <>
                        <Check className="w-3 h-3" aria-hidden="true" />
                        <span>
                          {isSignedIn ? 'Auto-saved to cloud' : 'Auto-saved on device'}
                        </span>
                      </>
                    )}
                    {autoSaveStatus === 'error' && (
                      <>
                        <AlertCircle className="w-3 h-3" aria-hidden="true" />
                        <span>Save failed — click Save to retry</span>
                      </>
                    )}
                  </span>
                </>
              )}
              {savedNotice && (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1 font-medium text-blue-700">
                    <Check className="w-3 h-3" aria-hidden="true" />
                    {savedNotice}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowProjectsDrawer((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
          >
            <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>My Books ({projects.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              flushPendingSaveNow();
              onCreateNewProject();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Book</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSaveNow()}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            {isSaving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
            )}
            <span>Save</span>
          </button>

          <button
            type="button"
            onClick={() => setShowPreviewModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Preview Book</span>
          </button>

          <button
            type="button"
            disabled={exportingMode !== null}
            onClick={() => void handleExportPdf('digital')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-200 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            {exportingMode === 'digital' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
            )}
            <span>{exportingMode === 'digital' ? exportProgress || 'Exporting...' : 'Digital PDF'}</span>
          </button>

          <button
            type="button"
            disabled={exportingMode !== null}
            onClick={() => void handleExportPdf('print')}
            title="High-resolution 300 DPI print-ready PDF with bleed & crop marks"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            {exportingMode === 'print' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>
              {exportingMode === 'print' ? exportProgress || 'Rendering 300 DPI...' : 'Print PDF'}
            </span>
          </button>
        </div>
      </section>

      {/* Saved Projects Drawer */}
      {showProjectsDrawer && (
        <section
          aria-label="Saved book projects"
          className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Saved Book Projects ({projects.length})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isSignedIn
                  ? 'Synced to your cloud account and saved locally for offline editing.'
                  : 'Saved on this device. Sign in to sync projects across devices.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowProjectsDrawer(false)}
              aria-label="Close saved projects panel"
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {projects.map((proj) => {
              const isCurrent = proj.id === activeProject.id;
              return (
                <div
                  key={proj.id}
                  className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                    isCurrent
                      ? 'border-blue-600 bg-blue-50/50'
                      : 'border-slate-200 bg-slate-50/40 hover:border-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      flushPendingSaveNow();
                      onSelectProject(proj.id);
                      setSelectedPageIndex(0);
                      setShowProjectsDrawer(false);
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="text-xs font-semibold text-slate-900 font-khmer truncate">
                      {proj.title}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {proj.pages.length} pages ·{' '}
                      {proj.language === 'bilingual'
                        ? 'Khmer + EN'
                        : proj.language === 'khmer'
                          ? 'Khmer'
                          : 'English'}
                    </p>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    {projects.length > 1 && (
                      <button
                        type="button"
                        onClick={() => void onDeleteProject(proj.id)}
                        aria-label={`Delete project ${proj.title}`}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Error Alert */}
      {errorMessage && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 px-4 py-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800"
        >
          <div className="flex items-start gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed">{errorMessage}</p>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            aria-label="Dismiss error"
            className="p-0.5 text-red-600 hover:text-red-900 rounded"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Main Two-Column Studio Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-[410px_minmax(0,1fr)] gap-5 items-start">
        {/* Left Control Rail */}
        <aside className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {/* Focused 3-Tab Switcher */}
          <div
            role="tablist"
            aria-label="Book creation tools"
            className="grid grid-cols-3 border-b border-slate-200 bg-slate-50/70"
          >
            <button
              type="button"
              role="tab"
              aria-selected={leftTab === 'story'}
              onClick={() => setLeftTab('story')}
              className={`inline-flex items-center justify-center gap-1.5 py-3 text-xs font-semibold border-b-2 transition-colors ${
                leftTab === 'story'
                  ? 'border-blue-700 text-blue-800 bg-white'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>AI Story</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={leftTab === 'characters'}
              onClick={() => setLeftTab('characters')}
              className={`inline-flex items-center justify-center gap-1.5 py-3 text-xs font-semibold border-b-2 transition-colors ${
                leftTab === 'characters'
                  ? 'border-blue-700 text-blue-800 bg-white'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Characters ({activeProject.characters.length})</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={leftTab === 'design'}
              onClick={() => setLeftTab('design')}
              className={`inline-flex items-center justify-center gap-1.5 py-3 text-xs font-semibold border-b-2 transition-colors ${
                leftTab === 'design'
                  ? 'border-blue-700 text-blue-800 bg-white'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Palette className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Templates</span>
            </button>
          </div>

          <div className="p-4 space-y-4">
            {/* TAB 1: AI Story Generator */}
            {leftTab === 'story' && (
              <>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="book-story-idea"
                      className="text-xs font-semibold text-slate-800"
                    >
                      Children’s Story Idea (Khmer or English)
                    </label>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500">
                      {activeProject.storyIdea.length}/{MAX_BOOK_STORY_IDEA_CHARS}
                    </span>
                  </div>
                  <textarea
                    id="book-story-idea"
                    rows={4}
                    value={activeProject.storyIdea}
                    disabled={isGeneratingStory}
                    onChange={(e) =>
                      updateProject({
                        storyIdea: e.target.value.slice(0, MAX_BOOK_STORY_IDEA_CHARS),
                      })
                    }
                    placeholder="Describe your story hero, setting, and lesson in Khmer or English..."
                    className="w-full p-2.5 text-sm font-khmer leading-relaxed text-slate-900 bg-slate-50/70 border border-slate-200 rounded-lg resize-y focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 focus:bg-white"
                  />

                  <div className="space-y-1.5 pt-0.5">
                    <span className="block text-[11px] font-medium text-slate-500">
                      Quick story starters:
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {QUICK_STORY_STARTERS.map((starter) => (
                        <button
                          key={starter.label}
                          type="button"
                          disabled={isGeneratingStory}
                          onClick={() =>
                            updateProject({
                              storyIdea: starter.idea,
                              language: starter.language,
                            })
                          }
                          className="px-2.5 py-1.5 text-[11px] font-medium font-khmer text-left text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-md transition-colors truncate"
                        >
                          {starter.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Language Selector */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-slate-800">
                    Book Language
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'bilingual', label: 'ខ្មែរ + EN' },
                        { id: 'khmer', label: 'ភាសាខ្មែរ' },
                        { id: 'english', label: 'English' },
                      ] as Array<{ id: BookLanguage; label: string }>
                    ).map((lang) => {
                      const active = activeProject.language === lang.id;
                      return (
                        <button
                          key={lang.id}
                          type="button"
                          onClick={() => updateProject({ language: lang.id })}
                          className={`py-2 px-2 text-xs font-semibold font-khmer rounded-lg border transition-colors ${
                            active
                              ? 'border-blue-700 bg-blue-50 text-blue-900'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          {lang.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Age Group & Page Count */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label htmlFor="book-age-select" className="block text-xs font-semibold text-slate-800">
                      Reading Age
                    </label>
                    <select
                      id="book-age-select"
                      value={activeProject.ageGroup}
                      onChange={(e) =>
                        updateProject({ ageGroup: e.target.value as BookAgeGroup })
                      }
                      className="w-full px-2.5 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                    >
                      <option value="3-5">Ages 3–5 (Early)</option>
                      <option value="6-8">Ages 6–8 (Storybook)</option>
                      <option value="9-12">Ages 9–12 (Chapter)</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="book-pages-select" className="block text-xs font-semibold text-slate-800">
                      Story Length
                    </label>
                    <select
                      id="book-pages-select"
                      value={pageCountOption}
                      onChange={(e) => setPageCountOption(Number(e.target.value))}
                      className="w-full px-2.5 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                    >
                      <option value={4}>4 Pages</option>
                      <option value={6}>6 Pages</option>
                      <option value={8}>8 Pages</option>
                      <option value={10}>10 Pages</option>
                    </select>
                  </div>
                </div>

                {/* Illustration Art Style */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="book-art-style" className="block text-xs font-semibold text-slate-800">
                      Illustration Art Style
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowStyleGuide(true)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:text-blue-900"
                    >
                      <BookMarked className="w-3 h-3" aria-hidden="true" />
                      <span>Style Guide</span>
                    </button>
                  </div>
                  <select
                    id="book-art-style"
                    value={activeArtStyleSpec.id}
                    onChange={(e) =>
                      updateProject({ artStyle: e.target.value as BookArtStyleId })
                    }
                    className="w-full px-2.5 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                  >
                    {BOOK_ART_STYLES.map((style) => (
                      <option key={style.id} value={style.id}>
                        {style.name}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-500 leading-snug">
                    {activeArtStyleSpec.description}
                  </p>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoIllustrateFirstPages}
                    onChange={(e) => setAutoIllustrateFirstPages(e.target.checked)}
                    className="rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                  />
                  <span>Auto-illustrate cover &amp; opening page after story generation</span>
                </label>

                <button
                  type="button"
                  disabled={isGeneratingStory || Boolean(illustratingPageId)}
                  onClick={() => void handleGenerateStory()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors"
                >
                  {isGeneratingStory ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Writing Story &amp; Character Sheet...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" aria-hidden="true" />
                      <span>Generate Story with AI</span>
                    </>
                  )}
                </button>

                {batchIllustrateStatus && (
                  <p className="text-xs text-blue-700 font-medium text-center">
                    {batchIllustrateStatus}
                  </p>
                )}

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      flushPendingSaveNow();
                      onNarrateBookInVoiceStudio(activeProject);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-900"
                  >
                    <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Narrate Book in Voice Studio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const sample: BookProject = {
                        ...createStarterBookProject(),
                        id: activeProject.id,
                        updatedAt: new Date().toISOString(),
                      };
                      scheduleAutoSave(sample);
                      onChangeActiveProject(sample);
                      setSelectedPageIndex(0);
                    }}
                    className="text-[11px] font-medium text-slate-500 hover:text-slate-800"
                  >
                    Load Sample
                  </button>
                </div>
              </>
            )}

            {/* TAB 2: Character Consistency Sheet */}
            {leftTab === 'characters' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-xs font-bold text-slate-900">
                      Character Consistency Sheet
                    </h2>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Locked outfits &amp; colors are injected into every page illustration.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddCharacter}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Add</span>
                  </button>
                </div>

                {activeProject.characters.length === 0 ? (
                  <div className="p-4 text-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70">
                    <p className="text-xs text-slate-600">
                      No characters yet. Generate a story or add your main character here.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
                    {activeProject.characters.map((char) => {
                      const swatches = extractHexColors(char.colorPalette);
                      return (
                        <div
                          key={char.id}
                          className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <input
                              type="text"
                              value={char.name}
                              onChange={(e) =>
                                handleUpdateCharacter(char.id, { name: e.target.value })
                              }
                              aria-label="Character name"
                              className="flex-1 text-xs font-bold font-khmer text-slate-900 bg-white px-2 py-1 border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
                            />
                            <button
                              type="button"
                              onClick={() => handleRemoveCharacter(char.id)}
                              aria-label={`Remove character ${char.name}`}
                              className="p-1 text-slate-400 hover:text-red-600 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={char.role}
                              onChange={(e) =>
                                handleUpdateCharacter(char.id, { role: e.target.value })
                              }
                              placeholder="Role (e.g., Hero)"
                              className="text-[11px] text-slate-800 bg-white px-2 py-1 border border-slate-200 rounded-md"
                            />
                            <div className="flex items-center gap-1 bg-white px-2 py-1 border border-slate-200 rounded-md">
                              {swatches.map((hex, i) => (
                                <span
                                  key={`${char.id}-hex-${i}`}
                                  className="w-3.5 h-3.5 rounded-full border border-slate-300 shrink-0"
                                  style={{ backgroundColor: hex }}
                                  title={hex}
                                />
                              ))}
                              <span className="text-[10px] font-mono text-slate-500 truncate ml-1">
                                {swatches[0]}
                              </span>
                            </div>
                          </div>

                          <textarea
                            rows={2}
                            value={char.appearance}
                            onChange={(e) =>
                              handleUpdateCharacter(char.id, { appearance: e.target.value })
                            }
                            placeholder="Appearance (hair, face, age, species)..."
                            className="w-full text-[11px] text-slate-700 bg-white p-2 border border-slate-200 rounded-md resize-none"
                          />
                          <input
                            type="text"
                            value={char.outfit}
                            onChange={(e) =>
                              handleUpdateCharacter(char.id, { outfit: e.target.value })
                            }
                            placeholder="Signature outfit & accessories..."
                            className="w-full text-[11px] text-slate-700 bg-white px-2 py-1.5 border border-slate-200 rounded-md"
                          />
                          <input
                            type="text"
                            value={char.colorPalette}
                            onChange={(e) =>
                              handleUpdateCharacter(char.id, { colorPalette: e.target.value })
                            }
                            placeholder="Hex color palette (e.g. #2563EB, #FACC15)"
                            className="w-full text-[11px] font-mono text-slate-600 bg-white px-2 py-1 border border-slate-200 rounded-md"
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: Book Templates, Trim Size & Metadata */}
            {leftTab === 'design' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-slate-800">
                    Book Theme Template
                  </span>
                  <div className="grid grid-cols-1 gap-2">
                    {BOOK_TEMPLATES.map((tpl) => {
                      const active = activeProject.templateId === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => updateProject({ templateId: tpl.id as BookTemplateId })}
                          className={`p-2.5 rounded-xl border text-left flex items-center gap-3 transition-colors ${
                            active
                              ? 'border-blue-700 bg-blue-50/50'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div
                            className="w-10 h-10 rounded-lg border shrink-0 flex items-center justify-center"
                            style={{
                              backgroundColor: tpl.paperBg,
                              borderColor: tpl.borderColor,
                            }}
                          >
                            <span
                              className="w-4 h-4 rounded-full"
                              style={{ backgroundColor: tpl.accentColor }}
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 font-khmer">
                              {tpl.name} · {tpl.khmerName}
                            </div>
                            <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                              {tpl.description}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label htmlFor="book-trim-select" className="block text-xs font-semibold text-slate-800">
                      Print Trim Size
                    </label>
                    <select
                      id="book-trim-select"
                      value={activeProject.trimSize}
                      onChange={(e) =>
                        updateProject({ trimSize: e.target.value as BookTrimSize })
                      }
                      className="w-full px-2.5 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-200 rounded-lg"
                    >
                      <option value="square-8.5">Square 8.5×8.5&quot;</option>
                      <option value="a4-landscape">A4 Landscape</option>
                      <option value="letter-portrait">Letter Portrait</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="book-font-scale" className="block text-xs font-semibold text-slate-800">
                      Story Text Size
                    </label>
                    <select
                      id="book-font-scale"
                      value={activeProject.fontScale}
                      onChange={(e) =>
                        updateProject({ fontScale: e.target.value as BookFontScale })
                      }
                      className="w-full px-2.5 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-200 rounded-lg"
                    >
                      <option value="normal">Standard</option>
                      <option value="large">Large (Kids)</option>
                      <option value="extra-large">Extra Large</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-slate-100">
                  <div className="space-y-1">
                    <label htmlFor="book-author-input" className="block text-xs font-semibold text-slate-800">
                      Author Credit
                    </label>
                    <input
                      id="book-author-input"
                      type="text"
                      value={activeProject.author}
                      onChange={(e) => updateProject({ author: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs text-slate-900 bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="book-moral-input" className="block text-xs font-semibold text-slate-800">
                      Story Moral / Learning Goal
                    </label>
                    <input
                      id="book-moral-input"
                      type="text"
                      value={activeProject.moral}
                      onChange={(e) => updateProject({ moral: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs font-khmer text-slate-900 bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Right Workspace: Page Filmstrip + Live Page Canvas & Inspector */}
        <div className="space-y-4 min-w-0">
          {/* Page Sequence Strip (Rearrangeable via Drag & Move Buttons) */}
          <section
            aria-label="Book pages sequence"
            className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Pages ({activeProject.pages.length}/{MAX_BOOK_PAGES})
                </h2>
                <span className="text-[11px] text-slate-500 hidden sm:inline">
                  Drag or use arrows to rearrange
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {missingIllustrationsCount > 0 && (
                  <button
                    type="button"
                    disabled={Boolean(illustratingPageId) || isGeneratingStory}
                    onClick={() => void handleIllustrateMissingPages()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 disabled:opacity-60 rounded-lg transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Illustrate Missing ({missingIllustrationsCount})</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleDuplicatePage}
                  disabled={activeProject.pages.length >= MAX_BOOK_PAGES}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 disabled:opacity-50 rounded-lg transition-colors"
                >
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Duplicate</span>
                </button>

                <button
                  type="button"
                  onClick={handleAddPage}
                  disabled={activeProject.pages.length >= MAX_BOOK_PAGES}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 disabled:opacity-50 rounded-lg transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add Page</span>
                </button>
              </div>
            </div>

            <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1">
              {activeProject.pages.map((page, idx) => {
                const isSelected = idx === safePageIndex;
                return (
                  <div
                    key={page.id}
                    draggable
                    onDragStart={() => setDragIndex(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragIndex !== null && dragIndex !== idx) {
                        handleMovePage(dragIndex, idx);
                      }
                      setDragIndex(null);
                    }}
                    onDragEnd={() => setDragIndex(null)}
                    className={`w-[126px] shrink-0 rounded-xl border p-1.5 transition-all cursor-pointer flex flex-col gap-1.5 ${
                      isSelected
                        ? 'border-blue-700 bg-blue-50/70 ring-2 ring-blue-600/20'
                        : 'border-slate-200 bg-slate-50/60 hover:border-slate-300'
                    }`}
                    onClick={() => setSelectedPageIndex(idx)}
                  >
                    <BookPageRenderer
                      project={activeProject}
                      page={page}
                      pageIndex={idx}
                      compact
                    />
                    <div className="flex items-center justify-between gap-1 px-0.5">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-800 truncate">
                        {page.layout !== 'text-only' &&
                          page.illustrationDataUrl &&
                          page.illustrationReviewStatus === 'approved' && (
                            <CheckCircle2
                              className="w-3 h-3 text-emerald-600 shrink-0"
                              aria-label="Illustration approved"
                            />
                          )}
                        {page.layout !== 'text-only' &&
                          page.illustrationDataUrl &&
                          page.illustrationReviewStatus === 'needs-revision' && (
                            <span
                              className="w-2 h-2 rounded-full bg-amber-500 shrink-0"
                              aria-label="Needs revision"
                            />
                          )}
                        <span className="truncate">
                          {idx === 0 ? 'Cover' : `Page ${idx + 1}`}
                        </span>
                      </span>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMovePage(idx, idx - 1);
                          }}
                          aria-label={`Move page ${idx + 1} left`}
                          className="p-0.5 text-slate-500 hover:text-slate-900 disabled:opacity-25 rounded"
                        >
                          <ArrowLeft className="w-3 h-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === activeProject.pages.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMovePage(idx, idx + 1);
                          }}
                          aria-label={`Move page ${idx + 1} right`}
                          className="p-0.5 text-slate-500 hover:text-slate-900 disabled:opacity-25 rounded"
                        >
                          <ArrowRight className="w-3 h-3" aria-hidden="true" />
                        </button>
                        {activeProject.pages.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeletePage(idx);
                            }}
                            aria-label={`Delete page ${idx + 1}`}
                            className="p-0.5 text-slate-400 hover:text-red-600 rounded"
                          >
                            <Trash2 className="w-3 h-3" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Live Page Preview + Editable Page Controls */}
          {currentPage && (
            <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_370px] gap-4 items-start">
              {/* Live Storybook Canvas */}
              <section
                aria-label="Active page preview"
                className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col items-center gap-3"
              >
                <div className="w-full flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900">
                      {safePageIndex === 0 ? 'Book Cover' : `Page ${safePageIndex + 1}`} Live Canvas
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Drag artwork directly to reposition · Text stays separate &amp; editable · 300 DPI print ready.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safePageIndex === 0}
                      onClick={() => setSelectedPageIndex((prev) => Math.max(0, prev - 1))}
                      aria-label="Previous page"
                      className="p-1.5 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200/80 disabled:opacity-35 rounded-lg"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <span className="text-xs font-mono tabular-nums text-slate-600 px-1">
                      {safePageIndex + 1}/{activeProject.pages.length}
                    </span>
                    <button
                      type="button"
                      disabled={safePageIndex >= activeProject.pages.length - 1}
                      onClick={() =>
                        setSelectedPageIndex((prev) =>
                          Math.min(activeProject.pages.length - 1, prev + 1),
                        )
                      }
                      aria-label="Next page"
                      className="p-1.5 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200/80 disabled:opacity-35 rounded-lg"
                    >
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="w-full max-w-[520px]">
                  <BookPageRenderer
                    project={activeProject}
                    page={currentPage}
                    pageIndex={safePageIndex}
                    isGeneratingArt={illustratingPageId === currentPage.id}
                    interactiveFraming
                    onUpdateTransform={(next) =>
                      updateCurrentPage({ illustrationTransform: next })
                    }
                  />
                </div>
              </section>

              {/* Editable Page Text, Layout & Illustration Inspector */}
              <section
                aria-label="Edit current page text, layout, and illustration"
                className="bg-white border border-slate-200 rounded-xl p-4 space-y-4"
              >
                {/* Page Layout Switcher */}
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                    <Layout className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                    <span>Page Layout</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {PAGE_LAYOUTS.map((layout) => {
                      const active = currentPage.layout === layout.id;
                      return (
                        <button
                          key={layout.id}
                          type="button"
                          onClick={() => updateCurrentPage({ layout: layout.id as PageLayoutId })}
                          className={`px-2 py-1.5 text-[11px] font-semibold rounded-lg border transition-colors ${
                            active
                              ? 'border-blue-700 bg-blue-50 text-blue-900'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          {layout.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Page Heading */}
                <div className="space-y-1">
                  <label htmlFor="page-heading-input" className="block text-xs font-semibold text-slate-800">
                    Page Heading
                  </label>
                  <input
                    id="page-heading-input"
                    type="text"
                    value={currentPage.title}
                    onChange={(e) => updateCurrentPage({ title: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs font-khmer text-slate-900 bg-slate-50/70 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white"
                  />
                </div>

                {/* Primary Story Text */}
                <div className="space-y-1">
                  <label htmlFor="page-primary-text" className="block text-xs font-semibold text-slate-800">
                    {activeProject.language === 'english'
                      ? 'Story Text (English)'
                      : activeProject.language === 'khmer'
                        ? 'Story Text (ភាសាខ្មែរ)'
                        : 'Primary Story Text (ភាសាខ្មែរ)'}
                  </label>
                  <textarea
                    id="page-primary-text"
                    rows={3}
                    value={currentPage.text}
                    onChange={(e) => updateCurrentPage({ text: e.target.value })}
                    className="w-full p-2.5 text-xs font-khmer leading-relaxed text-slate-900 bg-slate-50/70 border border-slate-200 rounded-lg resize-y focus:outline-none focus:border-blue-600 focus:bg-white"
                  />
                </div>

                {/* Secondary Translation Text (for Bilingual or optional subtitle) */}
                {(activeProject.language === 'bilingual' || currentPage.secondaryText.length > 0) && (
                  <div className="space-y-1">
                    <label htmlFor="page-secondary-text" className="block text-xs font-semibold text-slate-800">
                      English Translation / Subtitle
                    </label>
                    <textarea
                      id="page-secondary-text"
                      rows={2}
                      value={currentPage.secondaryText}
                      onChange={(e) => updateCurrentPage({ secondaryText: e.target.value })}
                      className="w-full p-2 text-xs leading-relaxed text-slate-800 bg-slate-50/70 border border-slate-200 rounded-lg resize-y focus:outline-none focus:border-blue-600 focus:bg-white"
                    />
                  </div>
                )}

                {/* Illustration Controls */}
                {currentPage.layout !== 'text-only' && (
                  <div className="pt-3 border-t border-slate-200 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-800">
                        Page Illustration
                      </span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setShowStyleGuide(true)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:text-blue-900"
                        >
                          <BookMarked className="w-3 h-3" aria-hidden="true" />
                          <span>Style Guide</span>
                        </button>
                        {currentPage.illustrationDataUrl && (
                          <button
                            type="button"
                            onClick={handleRemoveIllustration}
                            className="text-[11px] font-medium text-red-600 hover:text-red-800"
                          >
                            Remove Art
                          </button>
                        )}
                      </div>
                    </div>

                    <textarea
                      id="page-illustration-prompt"
                      rows={2}
                      value={currentPage.illustrationPrompt}
                      onChange={(e) =>
                        updateCurrentPage({ illustrationPrompt: e.target.value })
                      }
                      placeholder="Describe the characters' action and colorful setting for this page..."
                      className="w-full p-2 text-xs leading-relaxed text-slate-800 bg-slate-50/70 border border-slate-200 rounded-lg resize-y focus:outline-none focus:border-blue-600 focus:bg-white"
                    />

                    {/* Consistent Characters Appearing on This Page */}
                    {activeProject.characters.length > 0 && (
                      <div className="space-y-1">
                        <span className="block text-[11px] font-medium text-slate-500">
                          Consistent characters in this scene:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {activeProject.characters.map((char) => {
                            const checked = currentPage.featuredCharacterIds.includes(char.id);
                            return (
                              <button
                                key={char.id}
                                type="button"
                                onClick={() => handleToggleFeaturedCharacter(char.id)}
                                className={`px-2 py-1 text-[11px] font-medium font-khmer rounded-md border transition-colors ${
                                  checked
                                    ? 'border-blue-600 bg-blue-50 text-blue-900'
                                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                                }`}
                              >
                                {checked ? '✓ ' : '+ '}
                                {char.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={Boolean(illustratingPageId) || isGeneratingStory}
                        onClick={() => void handleGenerateCurrentPageArt()}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors"
                      >
                        {illustratingPageId === currentPage.id ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                            <span>Drawing...</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {currentPage.illustrationDataUrl ? 'Regenerate AI' : 'Generate AI Art'}
                            </span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => imageUploadRef.current?.click()}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 rounded-lg transition-colors"
                      >
                        <ImagePlus className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                        <span>{currentPage.illustrationDataUrl ? 'Replace Image' : 'Upload Image'}</span>
                      </button>
                    </div>

                    {/* Resize, Crop & Reposition Controls */}
                    {currentPage.illustrationDataUrl && (
                      <div className="pt-2.5 border-t border-slate-100 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-800">
                            <Crop className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                            <span>Resize, Crop &amp; Position</span>
                          </span>
                          <div className="flex items-center gap-1.5">
                            <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5">
                              <button
                                type="button"
                                onClick={() => updateCurrentPageTransform({ fit: 'cover' })}
                                aria-pressed={currentTransform.fit === 'cover'}
                                className={`px-2 py-0.5 text-[10px] font-semibold rounded transition-colors ${
                                  currentTransform.fit === 'cover'
                                    ? 'bg-white text-blue-800 shadow-2xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Fill / Crop
                              </button>
                              <button
                                type="button"
                                onClick={() => updateCurrentPageTransform({ fit: 'contain' })}
                                aria-pressed={currentTransform.fit === 'contain'}
                                className={`px-2 py-0.5 text-[10px] font-semibold rounded transition-colors ${
                                  currentTransform.fit === 'contain'
                                    ? 'bg-white text-blue-800 shadow-2xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Fit Whole
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                updateCurrentPage({
                                  illustrationTransform: { ...DEFAULT_ILLUSTRATION_TRANSFORM },
                                })
                              }
                              title="Reset zoom, size, and position"
                              aria-label="Reset illustration framing"
                              className="p-1 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100"
                            >
                              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <div className="space-y-0.5">
                            <div className="flex items-center justify-between text-[11px] text-slate-600">
                              <label htmlFor="art-zoom-slider">Zoom / Crop</label>
                              <span className="font-mono tabular-nums text-slate-800">
                                {Math.round(currentTransform.zoom * 100)}%
                              </span>
                            </div>
                            <input
                              id="art-zoom-slider"
                              data-testid="art-zoom-slider"
                              type="range"
                              min={100}
                              max={250}
                              step={5}
                              value={Math.round(currentTransform.zoom * 100)}
                              onChange={(e) =>
                                updateCurrentPageTransform({ zoom: Number(e.target.value) / 100 })
                              }
                              className="w-full accent-blue-700 cursor-pointer"
                            />
                          </div>

                          {currentPage.layout !== 'full-bleed' &&
                            currentPage.layout !== 'background-scene' && (
                              <div className="space-y-0.5">
                                <div className="flex items-center justify-between text-[11px] text-slate-600">
                                  <label htmlFor="art-size-slider">Artwork Frame Size</label>
                                  <span className="font-mono tabular-nums text-slate-800">
                                    {Math.round(currentTransform.frameScale * 100)}%
                                  </span>
                                </div>
                                <input
                                  id="art-size-slider"
                                  data-testid="art-size-slider"
                                  type="range"
                                  min={65}
                                  max={100}
                                  step={5}
                                  value={Math.round(currentTransform.frameScale * 100)}
                                  onChange={(e) =>
                                    updateCurrentPageTransform({
                                      frameScale: Number(e.target.value) / 100,
                                    })
                                  }
                                  className="w-full accent-blue-700 cursor-pointer"
                                />
                              </div>
                            )}

                          <div className="grid grid-cols-2 gap-2.5">
                            <div className="space-y-0.5">
                              <div className="flex items-center justify-between text-[11px] text-slate-600">
                                <label htmlFor="art-pan-x">Pan Left / Right</label>
                                <span className="font-mono tabular-nums text-slate-800">
                                  {Math.round(currentTransform.offsetX)}%
                                </span>
                              </div>
                              <input
                                id="art-pan-x"
                                type="range"
                                min={0}
                                max={100}
                                step={2}
                                value={Math.round(currentTransform.offsetX)}
                                onChange={(e) =>
                                  updateCurrentPageTransform({ offsetX: Number(e.target.value) })
                                }
                                className="w-full accent-blue-700 cursor-pointer"
                              />
                            </div>

                            <div className="space-y-0.5">
                              <div className="flex items-center justify-between text-[11px] text-slate-600">
                                <label htmlFor="art-pan-y">Pan Up / Down</label>
                                <span className="font-mono tabular-nums text-slate-800">
                                  {Math.round(currentTransform.offsetY)}%
                                </span>
                              </div>
                              <input
                                id="art-pan-y"
                                type="range"
                                min={0}
                                max={100}
                                step={2}
                                value={Math.round(currentTransform.offsetY)}
                                onChange={(e) =>
                                  updateCurrentPageTransform({ offsetY: Number(e.target.value) })
                                }
                                className="w-full accent-blue-700 cursor-pointer"
                              />
                            </div>
                          </div>
                        </div>

                        {/* Review & AI Improve Before Publishing */}
                        <div className="pt-2.5 border-t border-slate-100 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-slate-800">
                              Review Before Publishing
                            </span>
                            <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5">
                              {(
                                [
                                  { id: 'draft', label: 'Draft' },
                                  { id: 'needs-revision', label: 'Needs Edit' },
                                  { id: 'approved', label: 'Approved' },
                                ] as Array<{ id: IllustrationReviewStatus; label: string }>
                              ).map((opt) => {
                                const active = currentReviewStatus === opt.id;
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() =>
                                      handleUpdatePageReviewStatus(currentPage.id, opt.id)
                                    }
                                    className={`px-2 py-0.5 text-[10px] font-semibold rounded transition-colors ${
                                      active
                                        ? opt.id === 'approved'
                                          ? 'bg-emerald-600 text-white'
                                          : opt.id === 'needs-revision'
                                            ? 'bg-amber-500 text-slate-950'
                                            : 'bg-white text-slate-900 shadow-2xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <label htmlFor="art-improve-input" className="sr-only">
                              Ask AI to improve illustration
                            </label>
                            <input
                              id="art-improve-input"
                              type="text"
                              value={artImprovementNote}
                              onChange={(e) => setArtImprovementNote(e.target.value)}
                              placeholder="Ask AI to refine lighting, pose, or details..."
                              className="flex-1 min-w-0 px-2.5 py-1.5 text-[11px] text-slate-900 bg-slate-50/70 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:bg-white"
                            />
                            <button
                              type="button"
                              data-testid="improve-art-btn"
                              disabled={
                                Boolean(illustratingPageId) ||
                                isGeneratingStory ||
                                !artImprovementNote.trim()
                              }
                              onClick={() => void handleImproveCurrentPageArt()}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                            >
                              <RefreshCw className="w-3 h-3" aria-hidden="true" />
                              <span>Improve</span>
                            </button>
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {[
                              {
                                label: 'Warmer Lighting',
                                note: 'Add warmer golden-hour storybook lighting and soft glowing highlights',
                              },
                              {
                                label: 'Richer Background',
                                note: 'Add richer foreground flowers, foliage, and scenic storybook depth',
                              },
                              {
                                label: 'Closer Focus',
                                note: 'Bring the main characters closer with clearer expressive smiling faces',
                              },
                            ].map((preset) => (
                              <button
                                key={preset.label}
                                type="button"
                                disabled={Boolean(illustratingPageId) || isGeneratingStory}
                                onClick={() => void handleImproveCurrentPageArt(preset.note)}
                                className="px-2 py-0.5 text-[10px] font-medium text-slate-600 bg-slate-100 hover:bg-slate-200/80 disabled:opacity-50 rounded transition-colors"
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </div>

      {/* Interactive Book Preview Modal */}
      {showPreviewModal && (
        <BookPreviewModal
          project={activeProject}
          initialPageIndex={safePageIndex}
          exportingMode={exportingMode}
          exportProgress={exportProgress}
          onExportPdf={(mode) => void handleExportPdf(mode)}
          onUpdatePageReviewStatus={handleUpdatePageReviewStatus}
          onNarrateInVoiceStudio={() => {
            setShowPreviewModal(false);
            onNarrateBookInVoiceStudio(activeProject);
          }}
          onClose={() => setShowPreviewModal(false)}
        />
      )}

      {/* Illustration Style Guide Overlay */}
      {showStyleGuide && currentPage && (
        <IllustrationStyleGuideOverlay
          selectedStyleId={activeArtStyleSpec.id}
          characters={activeProject.characters}
          featuredCharacterIds={currentPage.featuredCharacterIds}
          pageIndex={safePageIndex}
          pageLayout={currentPage.layout}
          sceneMood={currentPage.sceneMood}
          onChangeArtStyle={(styleId) => updateProject({ artStyle: styleId })}
          onApplyPromptTemplate={(templatePrompt, mode) =>
            updateCurrentPage({
              illustrationPrompt: applyTemplateToScenePrompt(
                currentPage.illustrationPrompt,
                templatePrompt,
                mode,
              ),
            })
          }
          onOpenCharactersTab={() => setLeftTab('characters')}
          onClose={() => setShowStyleGuide(false)}
        />
      )}
    </div>
  );
}
