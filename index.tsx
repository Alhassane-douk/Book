/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GoogleGenAI } from '@google/genai';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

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
const getElement = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const tocList = getElement('toc-list');
const editor = getElement('editor');
const pageTitleInput = getElement<HTMLInputElement>('page-title-input');
const languageSelect = getElement<HTMLSelectElement>('language-select');
const generateBtn = getElement('generate-btn');
const downloadPdfBtn = getElement('download-pdf-btn');
const addChapterBtn = getElement('add-chapter-btn');
const generatorModal = getElement('generator-modal');
const modalCloseBtn = getElement('modal-close-btn');
// FIX: Cast modalGenerateBtn to HTMLButtonElement to access the 'disabled' property.
const modalGenerateBtn = getElement<HTMLButtonElement>('modal-generate-btn');
const promptTextarea = getElement<HTMLTextAreaElement>('prompt-textarea');
const loadingIndicator = getElement('loading-indicator');
const editorToolbar = getElement('editor-toolbar');

// --- STATE MANAGEMENT ---
let book: Book = { chapters: [] };
let activePageId: string | null = null;
let ai: GoogleGenAI;

// --- INITIALIZATION ---
function init() {
  if (!process.env.API_KEY) {
    editor.textContent = "Error: API_KEY environment variable not set.";
    return;
  }
  ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  // Load from localStorage
  const savedBook = localStorage.getItem('scientificBook');
  if (savedBook) {
    try {
      book = JSON.parse(savedBook);
    } catch (e) {
      console.error("Failed to parse book from localStorage", e);
      // book remains { chapters: [] }
    }
  }

  // If no chapters exist, create a default starting book.
  // This handles first-time load and corrupted/empty saved data.
  if (!book.chapters || book.chapters.length === 0) {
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
  } else if (!activePageId) {
    // If there are chapters but no active page, select the first one.
    activePageId = book.chapters[0]?.pages[0]?.id || null;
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
  book.chapters.forEach((chapter, chapterIndex) => {
    tocHtml += `
      <div class="chapter-item" data-chapter-id="${chapter.id}">
        <div class="chapter-header">
          <span class="chapter-title" contenteditable="true" data-chapter-id="${chapter.id}">${chapter.title}</span>
          <div class="chapter-controls">
            <button class="add-page-btn" title="Add Page" data-chapter-id="${chapter.id}"><i class="fa-solid fa-file-circle-plus"></i></button>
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
  tocList.innerHTML = tocHtml;
}

function renderEditor() {
  const page = findPage(activePageId);
  if (page) {
    pageTitleInput.value = page.title;
    if (editor.innerHTML !== page.content) {
       editor.innerHTML = page.content;
    }
    const lang = languageSelect.value;
    editor.className = lang === 'Arabic' ? 'rtl' : '';
    editor.setAttribute('data-placeholder', 'Start writing or generate content...');
  } else {
    pageTitleInput.value = '';
    editor.innerHTML = '';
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
  // TOC Clicks
  tocList.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    // FIX: Cast return values of closest() to specific element types to access the 'dataset' property.
    const pageItem = target.closest<HTMLElement>('.page-item');
    const addPageBtn = target.closest<HTMLButtonElement>('.add-page-btn');
    const deletePageBtn = target.closest<HTMLButtonElement>('.delete-page-btn');
    const deleteChapterBtn = target.closest<HTMLButtonElement>('.delete-chapter-btn');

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
        // Scroll the new page into view for better UX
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

  // Editor changes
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
      renderToc(); // To update title in TOC
    }
  });

  // Language select
  languageSelect.addEventListener('change', renderEditor);

  // Global buttons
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

    // Scroll the new chapter's page into view for better UX
    const newPageElement = tocList.querySelector(`.page-item.active`);
    if (newPageElement) {
        newPageElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  });

  generateBtn.addEventListener('click', () => generatorModal.style.display = 'flex');
  downloadPdfBtn.addEventListener('click', downloadAsPdf);

  // Modal
  modalCloseBtn.addEventListener('click', () => generatorModal.style.display = 'none');
  modalGenerateBtn.addEventListener('click', handleGenerate);

  // Toolbar
  editorToolbar.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    // FIX: Cast return value of closest() to HTMLButtonElement to access the 'dataset' property.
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
        if (target.type === 'color') { // Reset color picker value to black
          target.value = '#000000';
        }
    }
  });
}

// --- CORE FUNCTIONALITY ---
async function handleGenerate() {
  const page = findPage(activePageId);
  if (!page) {
    alert("Please select a page to generate content for.");
    return;
  }

  const userPrompt = promptTextarea.value;
  if (!userPrompt.trim()) {
    alert("Please enter a prompt.");
    return;
  }

  loadingIndicator.style.display = 'block';
  modalGenerateBtn.disabled = true;

  try {
    const fullPrompt = `You are a scientific writer. Write a section for a book about "${userPrompt}". The chapter is "${findParentChapter(activePageId!)?.title}" and the page is "${page.title}". Write in ${languageSelect.value}. Format the response in HTML.`;

    const responseStream = await ai.models.generateContentStream({
      model: 'gemini-2.5-flash',
      contents: fullPrompt,
    });
    
    // Clear placeholder before streaming
    if (editor.textContent === '') {
        editor.innerHTML = '';
    }
    
    // Create a temporary element to hold the streamed content
    const streamContainer = document.createElement('span');
    editor.appendChild(streamContainer);

    for await (const chunk of responseStream) {
      const chunkText = chunk.text;
      streamContainer.innerHTML += chunkText.replace(/\n/g, '<br>');
    }
    
    // Once streaming is done, merge the content
    page.content = editor.innerHTML;
    saveBook();
    renderEditor();

  } catch (error) {
    console.error("Error generating content:", error);
    editor.innerHTML += `<p style="color: red;">Error: Could not generate content. See console for details.</p>`;
  } finally {
    loadingIndicator.style.display = 'none';
    modalGenerateBtn.disabled = false;
    generatorModal.style.display = 'none';
    promptTextarea.value = '';
  }
}

async function downloadAsPdf() {
  const doc = new jsPDF({
    orientation: 'p',
    unit: 'px',
    format: 'a4',
  });

  const pdfWidth = doc.internal.pageSize.getWidth();
  const pdfHeight = doc.internal.pageSize.getHeight();
  
  const tempContainer = document.createElement('div');
  tempContainer.style.position = 'absolute';
  tempContainer.style.left = '-9999px';
  tempContainer.style.width = `${pdfWidth - 40}px`; // with padding
  tempContainer.style.color = 'black'; // for better canvas rendering
  tempContainer.style.background = 'white';
  document.body.appendChild(tempContainer);

  for (let i = 0; i < book.chapters.length; i++) {
    const chapter = book.chapters[i];
    
    // Add Chapter Title page
    tempContainer.innerHTML = `<h1 style="text-align: center; padding-top: 40%; font-family: 'Times New Roman', serif;">${chapter.title}</h1>`;
    const chapterCanvas = await html2canvas(tempContainer, { scale: 2 });
    const chapterImgData = chapterCanvas.toDataURL('image/png');
    if (i > 0) {
      doc.addPage();
    }
    doc.addImage(chapterImgData, 'PNG', 0, 0, pdfWidth, pdfHeight);

    for (const page of chapter.pages) {
      doc.addPage();
      tempContainer.innerHTML = `
        <div style="padding: 20px; font-family: 'Times New Roman', serif;">
          <h2 style="font-family: 'Times New Roman', serif;">${page.title}</h2>
          <hr/>
          ${page.content}
        </div>
      `;
      const pageCanvas = await html2canvas(tempContainer, { scale: 2 });
      const pageImgData = pageCanvas.toDataURL('image/png');
      const imgHeight = (pageCanvas.height * pdfWidth) / pageCanvas.width;
      
      let heightLeft = imgHeight;
      let position = 0;

      doc.addImage(pageImgData, 'PNG', 0, position, pdfWidth, imgHeight);
      heightLeft -= pdfHeight;

      while (heightLeft > 0) {
        position -= pdfHeight;
        doc.addPage();
        doc.addImage(pageImgData, 'PNG', 0, position, pdfWidth, imgHeight);
        heightLeft -= pdfHeight;
      }
    }
  }

  document.body.removeChild(tempContainer);
  doc.save('scientific_book.pdf');
}


// --- START THE APP ---
init();

export {};