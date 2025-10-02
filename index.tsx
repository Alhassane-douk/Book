/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GoogleGenAI } from '@google/genai';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import { setElementInnerHtml } from 'safevalues/dom';

// --- TYPE DEFINITIONS ---
interface Page {
  id: string;
  title: string;
  content: string;
}

interface Chapter {
  id:string;
  title: string;
  pages: Page[];
}

interface Book {
  chapters: Chapter[];
}

// --- DOM ELEMENT GETTERS ---
const getElement = <T extends HTMLElement>(id:string) => document.getElementById(id) as T;
const tocList = getElement('toc-list');
const editor = getElement('editor');
const pageTitleInput = getElement<HTMLInputElement>('page-title-input');
const languageSelect = getElement<HTMLSelectElement>('language-select');
const generateBtn = getElement('generate-btn');
const downloadPdfBtn = getElement('download-pdf-btn');
const addChapterBtn = getElement('add-chapter-btn');
const generatorModal = getElement('generator-modal');
const modalCloseBtn = getElement('modal-close-btn');
const modalGenerateBtn = getElement<HTMLButtonElement>('modal-generate-btn');
const promptTextarea = getElement<HTMLTextAreaElement>('prompt-textarea');
const loadingIndicator = getElement('loading-indicator');
const editorToolbar = getElement('editor-toolbar');
const pdfExportModal = getElement('pdf-export-modal');

// --- STATE MANAGEMENT ---
let book: Book = { chapters: [] };
let activePageId: string | null = null;
let ai: GoogleGenAI;

// --- INITIALIZATION ---
function init() {
  if (process.env.API_KEY) {
    try {
      ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    } catch (error) {
      console.error("Failed to initialize GoogleGenAI:", error);
      editor.textContent = "Error: Failed to initialize the AI component. A valid API key is required. Please check the console for details.";
      generateBtn.disabled = true;
    }
  } else {
    editor.textContent = "Error: API_KEY environment variable not set. AI features are disabled.";
    generateBtn.disabled = true;
  }
  
  const savedBook = localStorage.getItem('scientificBook');
  if (savedBook) {
    book = JSON.parse(savedBook);
    if (book.chapters.length > 0 && book.chapters[0].pages.length > 0) {
      activePageId = book.chapters[0].pages[0].id;
    }
  } else {
    const newChapterId = `chapter-${Date.now()}`;
    const newPageId = `page-${Date.now()}`;
    book = {
      chapters: [{
        id: newChapterId,
        title: 'Introduction',
        pages: [{ id: newPageId, title: 'First Page', content: '' }],
      }]
    };
    activePageId = newPageId;
  }

  setupEventListeners();
  render();
}

// --- RENDERING LOGIC ---
function render() {
  saveBook();
  renderToc();
  renderEditor();
}

function renderToc() {
  let tocHtml = '';
  book.chapters.forEach((chapter) => {
    tocHtml += `
      <div class="chapter-item" data-chapter-id="${chapter.id}">
        <div class="chapter-header">
          <span class="chapter-title" contenteditable="true" data-chapter-id="${chapter.id}">${chapter.title}</span>
          <div class="chapter-controls">
            <button class="add-page-btn" title="Add Page" data-chapter-id="${chapter.id}"><i class="fa-solid fa-file-circle-plus"></i></button>
            <button class="regenerate-chapter-btn" title="Regenerate Chapter" data-chapter-id="${chapter.id}"><i class="fa-solid fa-arrows-rotate"></i></button>
            <button class="delete-chapter-btn" title="Delete Chapter" data-chapter-id="${chapter.id}"><i class="fa-solid fa-trash"></i></button>
          </div>
        </div>
        <ul class="page-list">
          ${chapter.pages.map(page => `
            <li class="page-item ${page.id === activePageId ? 'active' : ''}" data-page-id="${page.id}">
              <span class="page-title">${page.title}</span>
              <div class="page-controls">
                <button class="delete-page-btn" title="Delete Page" data-page-id="${page.id}"><i class="fa-solid fa-trash"></i></button>
              </div>
            </li>
          `).join('')}
        </ul>
      </div>
    `;
  });
  setElementInnerHtml(tocList, {
    toString: () => tocHtml
  });
}

function renderEditor() {
  const page = findPage(activePageId);
  if (page) {
    pageTitleInput.value = page.title;
    if (editor.innerHTML !== page.content) {
       setElementInnerHtml(editor, { toString: () => page.content });
    }
    const lang = languageSelect.value;
    editor.className = lang === 'Arabic' ? 'rtl' : '';
    editor.setAttribute('data-placeholder', 'Start writing or generate content...');
  } else {
    pageTitleInput.value = '';
    setElementInnerHtml(editor, { toString: () => '' });
    editor.setAttribute('data-placeholder', 'Select a page or create a new one to start.');
  }
}

// --- STATE HELPERS ---
function findPage(pageId: string | null): Page | undefined {
  if (!pageId) return undefined;
  for (const chapter of book.chapters) {
    const page = chapter.pages.find(p => p.id === pageId);
    if (page) return page;
  }
  return undefined;
}

function findChapter(chapterId: string): Chapter | undefined {
  return book.chapters.find(c => c.id === chapterId);
}

function findParentChapter(pageId: string): Chapter | undefined {
    for (const chapter of book.chapters) {
        if (chapter.pages.some(p => p.id === pageId)) {
            return chapter;
        }
    }
    return undefined;
}


function saveBook() {
  localStorage.setItem('scientificBook', JSON.stringify(book));
}

// --- EVENT LISTENERS ---
function setupEventListeners() {
  tocList.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const pageItem = target.closest<HTMLElement>('.page-item');
    const addPageBtn = target.closest<HTMLButtonElement>('.add-page-btn');
    const deletePageBtn = target.closest<HTMLButtonElement>('.delete-page-btn');
    const deleteChapterBtn = target.closest<HTMLButtonElement>('.delete-chapter-btn');
    const regenerateChapterBtn = target.closest<HTMLButtonElement>('.regenerate-chapter-btn');

    if (pageItem) {
      activePageId = pageItem.dataset.pageId!;
      render();
    } else if (addPageBtn) {
      const chapterId = addPageBtn.dataset.chapterId!;
      const chapter = findChapter(chapterId);
      if(chapter) {
        const newPageId = `page-${Date.now()}`;
        chapter.pages.push({ id: newPageId, title: 'New Page', content: '' });
        activePageId = newPageId;
        render();
        const newPageElement = tocList.querySelector(`.page-item.active`);
        if (newPageElement) {
            newPageElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }
    } else if (deletePageBtn) {
        const pageId = deletePageBtn.dataset.pageId!;
        const chapter = findParentChapter(pageId);
        if(chapter && confirm('Are you sure you want to delete this page?')) {
            chapter.pages = chapter.pages.filter(p => p.id !== pageId);
            if(activePageId === pageId) {
                activePageId = chapter.pages[0]?.id || null;
            }
            render();
        }
    } else if (deleteChapterBtn) {
        const chapterId = deleteChapterBtn.dataset.chapterId!;
        if(confirm('Are you sure you want to delete this chapter and all its pages?')) {
            book.chapters = book.chapters.filter(c => c.id !== chapterId);
            if (!findParentChapter(activePageId!)) {
                 activePageId = book.chapters[0]?.pages[0]?.id || null;
            }
            render();
        }
    } else if (regenerateChapterBtn) {
        const chapterId = regenerateChapterBtn.dataset.chapterId!;
        handleRegenerateChapter(chapterId);
    }
  });

  tocList.addEventListener('blur', (e) => {
    const target = e.target as HTMLElement;
    if (target.classList.contains('chapter-title')) {
        const chapterId = target.dataset.chapterId!;
        const chapter = findChapter(chapterId);
        if(chapter) {
            chapter.title = target.textContent || "Untitled Chapter";
            saveBook();
        }
    }
  }, true);

  editor.addEventListener('input', () => {
    const page = findPage(activePageId);
    if (page) {
      page.content = editor.innerHTML;
      saveBook();
    }
  });

  pageTitleInput.addEventListener('input', () => {
    const page = findPage(activePageId);
    if (page) {
      page.title = pageTitleInput.value;
      saveBook();
      renderToc();
    }
  });

  languageSelect.addEventListener('change', renderEditor);

  addChapterBtn.addEventListener('click', () => {
    const newChapterId = `chapter-${Date.now()}`;
    const newPageId = `page-${Date.now()}`;
    const newChapter: Chapter = {
      id: newChapterId,
      title: 'New Chapter',
      pages: [{ id: newPageId, title: 'New Page', content: '' }]
    };
    book.chapters.push(newChapter);
    activePageId = newPageId;
    render();

    const newPageElement = tocList.querySelector(`.page-item.active`);
    if (newPageElement) {
        newPageElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  });

  generateBtn.addEventListener('click', () => {
    const page = findPage(activePageId);
    if (!page) {
      alert("Please select a page to generate content for.");
      return;
    }
    promptTextarea.value = '';
    generatorModal.style.display = 'flex';
  });
  downloadPdfBtn.addEventListener('click', downloadAsPdf);

  modalCloseBtn.addEventListener('click', () => generatorModal.style.display = 'none');
  modalGenerateBtn.addEventListener('click', () => handleGenerate(activePageId));

  editorToolbar.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const button = target.closest<HTMLButtonElement>('.toolbar-btn');
    if (button) {
      const command = button.dataset.command!;
      document.execCommand(command, false);
      editor.focus();
    }
  });

   editorToolbar.addEventListener('change', (e) => {
    const target = e.target as HTMLSelectElement | HTMLInputElement;
    const command = target.dataset.command!;
    if (command) {
        document.execCommand(command, false, target.value);
        editor.focus();
        if (target.type === 'color') {
          target.value = '#000000';
        }
    }
  });
}

// --- CORE FUNCTIONALITY ---
async function handleGenerate(pageId: string | null, prompt?: string) {
  const page = findPage(pageId);
  if (!page) {
    alert("Please select a page to generate content for.");
    return;
  }

  const userPrompt = prompt || promptTextarea.value;
  if (!userPrompt.trim()) {
    alert("Please enter a prompt.");
    return;
  }

  loadingIndicator.style.display = 'flex';
  modalGenerateBtn.disabled = true;

  try {
    const fullPrompt = `You are a scientific writer. Write a section for a book about "${userPrompt}". The chapter is "${findParentChapter(pageId!)?.title}" and the page is "${page.title}". Write in ${languageSelect.value}. Format the response in HTML.`;

    const responseStream = await ai.models.generateContentStream({
      model: 'gemini-2.5-flash',
      contents: fullPrompt,
    });
    
    let fullResponse = '';
    for await (const chunk of responseStream) {
      const chunkText = chunk.text;
      fullResponse += chunkText.replace(/\n/g, '<br>');
    }
    
    page.content = fullResponse;
    if (page.id === activePageId) {
        renderEditor();
    }
    saveBook();

  } catch (error) {
    console.error("Error generating content:", error);
    if (page.id === activePageId) {
      editor.innerHTML += `<p style="color: red;">Error: Could not generate content. See console for details.</p>`;
    }
  } finally {
    if (page.id === activePageId) {
      loadingIndicator.style.display = 'none';
      modalGenerateBtn.disabled = false;
      generatorModal.style.display = 'none';
      promptTextarea.value = '';
    }
  }
}

async function handleRegenerateChapter(chapterId: string) {
    const chapter = findChapter(chapterId);
    if (!chapter) return;

    const userPrompt = prompt("Enter a prompt to regenerate the entire chapter. Each page will be regenerated based on this prompt and its title.");
    if (!userPrompt || !userPrompt.trim()) {
        alert("A prompt is required to regenerate the chapter.");
        return;
    }
    
    if (!confirm(`Are you sure you want to regenerate all pages in "${chapter.title}"? This action cannot be undone.`)) {
        return;
    }

    pdfExportModal.style.display = 'flex'; // Re-use the PDF modal for loading state

    try {
        for (const page of chapter.pages) {
            // We pass the page id and the user prompt to the modified handleGenerate function
            await handleGenerate(page.id, `${userPrompt} for the page titled "${page.title}"`);
        }
        alert(`Chapter "${chapter.title}" has been regenerated successfully.`);
    } catch (error) {
        console.error("Error regenerating chapter:", error);
        alert("An error occurred while regenerating the chapter. See console for details.");
    } finally {
        pdfExportModal.style.display = 'none';
        render(); // Re-render everything to show the new content
    }
}


async function downloadAsPdf() {
  pdfExportModal.style.display = 'flex';
  await new Promise(resolve => setTimeout(resolve, 50));

  try {
    const doc = new jsPDF({
      orientation: 'p',
      unit: 'pt',
      format: 'a4',
    });

    const source = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          @import url('https://fonts.googleapis.com/css2?family=Merriweather:wght@400;700&family=Roboto:wght@400;500;700&display=swap');
          body { font-family: 'Merriweather', serif; color: #333; }
          h1, h2, h3 { font-family: 'Roboto', sans-serif; }
          h1.chapter-title { text-align: center; font-size: 24pt; margin-top: 40%; }
          .page-break { page-break-before: always; }
          .page-content { padding: 40pt; }
          .page-title { font-size: 20pt; }
        </style>
      </head>
      <body>
        ${book.chapters.map(chapter => `
          <h1 class="chapter-title">${chapter.title}</h1>
          ${chapter.pages.map(page => `
            <div class="page-break"></div>
            <div class="page-content">
              <h2 class="page-title">${page.title}</h2>
              <hr>
              ${page.content}
            </div>
          `).join('')}
        `).join('<div class="page-break"></div>')}
      </body>
      </html>
    `;

    await doc.html(source, {
        callback: function(doc) {
            doc.save('scientific_book.pdf');
        },
        x: 0,
        y: 0,
        width: 595,
        windowWidth: 800
    });

  } catch (error) {
    console.error("Error exporting PDF:", error);
    alert("There was an error exporting the PDF. See console for details.");
  } finally {
    pdfExportModal.style.display = 'none';
  }
}

// --- START THE APP ---
init();

export {};