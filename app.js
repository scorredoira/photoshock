class PhotoshopApp {
    constructor() {
        this.canvas = document.getElementById('mainCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.currentTool = 'select';
        this.isDrawing = false;
        this.layers = [];
        this.currentLayerIndex = 0;
        this.history = [];
        this.historyStep = -1;
        this.maxHistory = 50;
        this.clipboard = null;
        this.transform = null;
        this.quickMoving = false;
        this.quickMoveStartX = 0;
        this.quickMoveStartY = 0;
        this.hasChanges = false;
        this.isTransformingHandle = false;
        this.currentHandle = null;

        // Clipboard for copy/paste operations
        this.clipboard = null;

        this.toolSettings = {
            brush: {
                size: 5,
                opacity: 100,
                hardness: 100,
                color: '#000000'
            },
            text: {
                font: 'Arial',
                size: 24,
                bold: false,
                italic: false,
                color: '#000000'
            },
            eraser: {
                size: 10,
                opacity: 100
            }
        };

        this.colors = {
            foreground: '#000000',
            background: '#ffffff'
        };
        this.activeColorType = 'foreground';

        this.zoom = 1;
        this.pan = { x: 0, y: 0 };
        this.offsetX = 0; // Pan offset X for coordinate system
        this.offsetY = 0; // Pan offset Y for coordinate system
        
        // Initialize coordinate system
        this.coordinates = new CoordinateSystem(this);
        
        // Original file info for export
        this.originalFileName = 'image';
        this.originalFormat = 'png';

        this.init();
    }

    init() {
        this.setupCanvas();

        // Try to restore from localStorage
        if (!this.restoreFromLocalStorage()) {
            this.createInitialLayer();
        }

        this.setupEventListeners();
        this.setupKeyboardShortcuts();
        this.setupNavigator();
        this.setupClipboard();
        this.setupDragAndDrop();
        this.setupHelpPopup();
        this.setupSelectMenu();
        this.updateLayersList();
        this.updateToolProperties();
        this.initializeColors();

        // Autosave disabled - manual save only with Ctrl+S
    }

    setupCanvas() {
        this.canvas.width = 800;
        this.canvas.height = 600;
        this.ctx.imageSmoothingEnabled = true;
        this.ctx.imageSmoothingQuality = 'high';

        document.getElementById('canvasWidth').textContent = this.canvas.width;
        document.getElementById('canvasHeight').textContent = this.canvas.height;
    }

    createInitialLayer() {
        const layer = {
            id: Date.now(),
            name: 'Background',
            canvas: document.createElement('canvas'),
            visible: true,
            opacity: 100,
            blendMode: 'normal',
            locked: false,
            x: 0,
            y: 0,
            width: this.canvas.width,
            height: this.canvas.height,
            rotation: 0,
            scale: { x: 1, y: 1 }
        };

        layer.canvas.width = this.canvas.width;
        layer.canvas.height = this.canvas.height;
        const ctx = layer.canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, layer.canvas.width, layer.canvas.height);

        this.layers.push(layer);
        this.currentLayerIndex = 0;
        this.renderCanvas();
    }

    setupEventListeners() {
        this.canvas.addEventListener('mousedown', this.handleMouseDown.bind(this));
        this.canvas.addEventListener('mousemove', this.handleMouseMove.bind(this));
        this.canvas.addEventListener('mouseup', this.handleMouseUp.bind(this));
        this.canvas.addEventListener('mouseleave', this.handleMouseUp.bind(this));
        this.canvas.addEventListener('dblclick', this.handleDoubleClick.bind(this));

        // Disable native drag behavior
        this.canvas.addEventListener('dragstart', (e) => e.preventDefault());
        this.canvas.addEventListener('drag', (e) => e.preventDefault());
        this.canvas.addEventListener('dragend', (e) => e.preventDefault());
        this.canvas.setAttribute('draggable', 'false');

        // Setup transform handles
        this.setupTransformHandles();

        document.querySelectorAll('.tool').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const newTool = btn.dataset.tool;

                // Auto-commit any active selection when changing tools
                if (this.toolsManager && this.toolsManager.selectedContent && this.toolsManager.hasBeenMoved && this.currentTool === 'select' && newTool !== 'select') {
                    this.toolsManager.commitSelection();
                }

                // Clear crop area when changing away from crop tool
                if (this.toolsManager && this.currentTool === 'crop' && newTool !== 'crop') {
                    this.toolsManager.clearCropArea();
                }

                document.querySelectorAll('.tool').forEach(t => t.classList.remove('active'));
                btn.classList.add('active');
                this.currentTool = newTool;
                this.updateToolProperties();
                this.updateCursor();
            });
        });

        document.getElementById('brushSize').addEventListener('input', (e) => {
            this.toolSettings.brush.size = parseInt(e.target.value);
            document.getElementById('brushSizeValue').textContent = e.target.value;
        });

        document.getElementById('brushOpacity').addEventListener('input', (e) => {
            this.toolSettings.brush.opacity = parseInt(e.target.value);
            document.getElementById('brushOpacityValue').textContent = e.target.value;
        });

        document.getElementById('brushHardness').addEventListener('input', (e) => {
            this.toolSettings.brush.hardness = parseInt(e.target.value);
            document.getElementById('brushHardnessValue').textContent = e.target.value;
        });

        document.getElementById('colorPicker').addEventListener('input', (e) => {
            if (this.activeColorType === 'background') {
                this.colors.background = e.target.value;
                document.getElementById('bgColor').style.background = e.target.value;
            } else {
                this.colors.foreground = e.target.value;
                this.toolSettings.brush.color = e.target.value;
                this.toolSettings.text.color = e.target.value;
                document.getElementById('fgColor').style.background = e.target.value;
                // Update text preview in real time
                if (this.activeTextEditor) {
                    this.renderTextPreview();
                }
            }
        });

        // Color box click handlers
        document.getElementById('fgColor').addEventListener('click', () => {
            this.activeColorType = 'foreground';
            document.getElementById('colorPicker').value = this.colors.foreground;
            document.getElementById('colorPicker').click();
        });

        document.getElementById('bgColor').addEventListener('click', () => {
            this.activeColorType = 'background';
            document.getElementById('colorPicker').value = this.colors.background;
            document.getElementById('colorPicker').click();
        });

        // Swap and reset color handlers
        document.querySelector('.swap-colors').addEventListener('click', () => {
            this.swapColors();
        });

        document.querySelector('.reset-colors').addEventListener('click', () => {
            this.resetColors();
        });

        document.getElementById('layerOpacity').addEventListener('input', (e) => {
            const opacity = parseInt(e.target.value);
            document.getElementById('layerOpacityValue').textContent = opacity + '%';
            if (this.layers[this.currentLayerIndex]) {
                this.layers[this.currentLayerIndex].opacity = opacity;
                this.renderCanvas();
            }
        });

        document.getElementById('blendMode').addEventListener('change', (e) => {
            if (this.layers[this.currentLayerIndex]) {
                this.layers[this.currentLayerIndex].blendMode = e.target.value;
                this.renderCanvas();
            }
        });

        document.getElementById('newLayer').addEventListener('click', () => {
            this.createNewLayer();
        });

        document.getElementById('deleteLayer').addEventListener('click', () => {
            this.deleteCurrentLayer();
        });

        document.getElementById('flattenImage').addEventListener('click', () => {
            this.flattenImage();
        });

        document.getElementById('fontFamily').addEventListener('change', (e) => {
            this.toolSettings.text.font = e.target.value;
            // Update text preview in real time
            if (this.activeTextEditor) {
                this.renderTextPreview();
                this.updateTextCursor();
                // Restore focus to text editor after changing font
                setTimeout(() => {
                    if (this.activeTextEditor && this.activeTextEditor.element) {
                        this.activeTextEditor.element.focus();
                    }
                }, 10);
            }
        });

        document.getElementById('fontSize').addEventListener('input', (e) => {
            this.toolSettings.text.size = parseInt(e.target.value);
            // Update text preview and cursor in real time
            if (this.activeTextEditor) {
                // Update cursor height
                this.activeTextEditor.cursorElement.style.height = (this.toolSettings.text.size * (this.zoom || 1)) + 'px';
                this.renderTextPreview();
                this.updateTextCursor();
            }
        });

        // Also handle when fontSize input loses focus
        document.getElementById('fontSize').addEventListener('blur', (e) => {
            if (this.activeTextEditor) {
                setTimeout(() => {
                    if (this.activeTextEditor && this.activeTextEditor.element) {
                        this.activeTextEditor.element.focus();
                    }
                }, 50); // Slightly longer delay for number inputs
            }
        });

        document.getElementById('fontBold').addEventListener('change', (e) => {
            this.toolSettings.text.bold = e.target.checked;
            // Update text preview in real time
            if (this.activeTextEditor) {
                this.renderTextPreview();
                this.updateTextCursor();
            }
        });

        document.getElementById('fontItalic').addEventListener('change', (e) => {
            this.toolSettings.text.italic = e.target.checked;
            // Update text preview in real time
            if (this.activeTextEditor) {
                this.renderTextPreview();
                this.updateTextCursor();
            }
        });

        // File menu
        document.getElementById('fileMenu').addEventListener('click', (e) => {
            this.showFileMenu(e);
        });

        // Image menu
        document.getElementById('imageMenu').addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.showImageMenu(e);
        });

        // Layer menu
        document.addEventListener('click', (e) => {
            if (e.target.classList.contains('menu-item') && e.target.textContent === 'Layer') {
                this.showLayerMenu(e);
            }
        });
    }

    setupKeyboardShortcuts() {
        document.addEventListener('keyup', (e) => {
            // Reset cursor when releasing Command/Ctrl
            if (e.key === 'Meta' || e.key === 'Control') {
                if (!this.quickMoving) {
                    this.updateCursor();
                }
            }
        });

        document.addEventListener('keydown', (e) => {
            // Don't handle global shortcuts if text editor is active
            if (this.activeTextEditor) {
                // Only handle F1 and Escape when text editor is active
                if (e.key === 'F1') {
                    e.preventDefault();
                    document.getElementById('helpPopup').classList.remove('hidden');
                }
                return;
            }

            if (e.ctrlKey || e.metaKey) {
                switch (e.key.toLowerCase()) {
                    case 'z':
                        e.preventDefault();
                        if (e.shiftKey) {
                            this.redo();
                        } else {
                            this.undo();
                        }
                        break;
                    case 'y':
                        e.preventDefault();
                        this.redo();
                        break;
                    case 's':
                        e.preventDefault();
                        if (e.shiftKey) {
                            this.saveToLocalStorage();
                            this.showStatus('Project saved to localStorage');
                        } else {
                            this.saveImage();
                        }
                        break;
                    case 'o':
                        e.preventDefault();
                        document.getElementById('fileInput').click();
                        break;
                    case 'c':
                        e.preventDefault();
                        this.copySelection();
                        break;
                    case 'v':
                        e.preventDefault();
                        this.pasteFromClipboard();
                        break;
                    case 't':
                        e.preventDefault();
                        if (this.transform) {
                            this.cancelTransform();
                        } else {
                            this.startTransform();
                        }
                        break;
                }
            }

            // F1 for Help
            if (e.key === 'F1') {
                e.preventDefault();
                document.getElementById('helpPopup').classList.remove('hidden');
            }

            // Handle arrow keys for moving selection (PS 3.0 style)
            if (this.toolsManager && this.toolsManager.selectionBounds && this.currentTool === 'select') {
                let moved = false;
                const isContentMove = e.ctrlKey || e.metaKey;

                switch (e.key) {
                    case 'ArrowUp':
                        this.toolsManager.moveSelectionByKeyboard(0, -1, isContentMove);
                        moved = true;
                        break;
                    case 'ArrowDown':
                        this.toolsManager.moveSelectionByKeyboard(0, 1, isContentMove);
                        moved = true;
                        break;
                    case 'ArrowLeft':
                        this.toolsManager.moveSelectionByKeyboard(-1, 0, isContentMove);
                        moved = true;
                        break;
                    case 'ArrowRight':
                        this.toolsManager.moveSelectionByKeyboard(1, 0, isContentMove);
                        moved = true;
                        break;
                }
                if (moved) {
                    e.preventDefault();
                    return;
                }
            }

            // Handle Delete key to clear selection
            if (e.key === 'Delete' || e.key === 'Backspace') {
                if (this.toolsManager && this.toolsManager.selectionBounds && this.currentTool === 'select') {
                    e.preventDefault();
                    this.deleteSelection();
                    return;
                }
            }

            if (!e.ctrlKey && !e.metaKey) {
                // Only handle tool shortcuts when Ctrl/Cmd is NOT pressed
                switch (e.key.toLowerCase()) {
                    case 'b':
                        this.selectTool('brush');
                        break;
                    case 'e':
                        this.selectTool('eraser');
                        break;
                    case 't':
                        this.selectTool('text');
                        break;
                    case 'v':
                        this.selectTool('move');
                        break;
                    case 'c':
                        this.selectTool('crop');
                        break;
                    case 'h':
                        this.selectTool('hand');
                        break;
                    case 'd':
                        this.resetColors();
                        break;
                    case 'x':
                        this.swapColors();
                        break;
                }

                if (e.key >= '1' && e.key <= '9') {
                    const opacity = parseInt(e.key) * 10;
                    this.setCurrentLayerOpacity(opacity);
                }
            }
        });
    }

    setupNavigator() {
        this.navigatorCanvas = document.getElementById('navigatorCanvas');
        this.navigatorCtx = this.navigatorCanvas.getContext('2d');
        this.navigatorViewport = document.getElementById('navigatorViewport');
        this.zoomSlider = document.getElementById('zoomSlider');
        this.zoomLevel = document.getElementById('zoomLevel');


        // Set navigator canvas size
        this.navigatorCanvas.width = 120;
        this.navigatorCanvas.height = 90;

        // Setup zoom slider
        this.zoomSlider.addEventListener('input', (e) => {
            const zoomValue = parseFloat(e.target.value);
            this.setZoom(zoomValue / 100);
        });

        // Setup navigator viewport dragging
        this.setupNavigatorViewport();

        // Update navigator when canvas wrapper is scrolled
        const canvasWrapper = document.getElementById('canvasWrapper');
        if (canvasWrapper) {
            canvasWrapper.addEventListener('scroll', () => {
                this.updateNavigatorViewport();
            });
        }

        // Initial update
        this.updateNavigator();
    }

    setZoom(zoom) {
        this.zoom = Math.max(0.125, Math.min(4, zoom)); // 12.5% to 400%
        this.canvas.style.transform = `scale(${this.zoom})`;

        // Update zoom display
        this.zoomLevel.textContent = Math.round(this.zoom * 100) + '%';
        this.zoomSlider.value = this.zoom * 100;

        // Update navigator
        this.updateNavigatorViewport();
    }

    updateNavigator() {
        // Clear navigator canvas
        this.navigatorCtx.clearRect(0, 0, this.navigatorCanvas.width, this.navigatorCanvas.height);
        this.navigatorCtx.fillStyle = '#ffffff';
        this.navigatorCtx.fillRect(0, 0, this.navigatorCanvas.width, this.navigatorCanvas.height);

        // Calculate scale to fit canvas in navigator
        const scaleX = this.navigatorCanvas.width / this.canvas.width;
        const scaleY = this.navigatorCanvas.height / this.canvas.height;
        const scale = Math.min(scaleX, scaleY);

        // Calculate centered position
        const scaledWidth = this.canvas.width * scale;
        const scaledHeight = this.canvas.height * scale;
        const offsetX = (this.navigatorCanvas.width - scaledWidth) / 2;
        const offsetY = (this.navigatorCanvas.height - scaledHeight) / 2;

        // Draw the main canvas content scaled down
        this.navigatorCtx.save();
        this.navigatorCtx.translate(offsetX, offsetY);
        this.navigatorCtx.scale(scale, scale);

        // Draw each visible layer
        this.layers.forEach(layer => {
            if (layer.visible) {
                this.navigatorCtx.save();
                this.navigatorCtx.globalAlpha = layer.opacity / 100;
                this.navigatorCtx.drawImage(layer.canvas, layer.x, layer.y, layer.width * layer.scale.x, layer.height * layer.scale.y);
                this.navigatorCtx.restore();
            }
        });

        this.navigatorCtx.restore();

        // Update viewport rectangle
        this.updateNavigatorViewport();
    }

    updateNavigatorViewport() {
        if (!this.navigatorViewport) return;

        // Calculate the viewport size and position in navigator space
        const canvasWrapper = document.getElementById('canvasWrapper');
        const canvasWrapperRect = canvasWrapper.getBoundingClientRect();
        const canvasRect = this.canvas.getBoundingClientRect();

        // Calculate scale factor for navigator
        const scaleX = this.navigatorCanvas.width / this.canvas.width;
        const scaleY = this.navigatorCanvas.height / this.canvas.height;
        const scale = Math.min(scaleX, scaleY);

        // Calculate navigator content size and offset
        const scaledWidth = this.canvas.width * scale;
        const scaledHeight = this.canvas.height * scale;
        const offsetX = (this.navigatorCanvas.width - scaledWidth) / 2;
        const offsetY = (this.navigatorCanvas.height - scaledHeight) / 2;

        // Calculate visible area in canvas coordinates
        const visibleWidth = canvasWrapper.clientWidth / this.zoom;
        const visibleHeight = canvasWrapper.clientHeight / this.zoom;

        // Calculate viewport position and size in navigator
        const viewportWidth = Math.min(visibleWidth * scale, scaledWidth);
        const viewportHeight = Math.min(visibleHeight * scale, scaledHeight);

        // Calculate actual viewport position based on scroll
        const scrollLeft = canvasWrapper.scrollLeft;
        const scrollTop = canvasWrapper.scrollTop;

        // Use actual scrollable dimensions from the DOM
        const maxScrollX = canvasWrapper.scrollWidth - canvasWrapper.clientWidth;
        const maxScrollY = canvasWrapper.scrollHeight - canvasWrapper.clientHeight;

        // Calculate viewport position in navigator coordinates
        const scrollRatioX = maxScrollX > 0 ? scrollLeft / maxScrollX : 0;
        const scrollRatioY = maxScrollY > 0 ? scrollTop / maxScrollY : 0;

        const maxMoveX = Math.max(0, scaledWidth - viewportWidth);
        const maxMoveY = Math.max(0, scaledHeight - viewportHeight);

        // Debug - let's see what's happening
        if (scrollLeft > maxScrollX * 0.8) { // Only log when near the edge
            console.log('Navigator viewport debug:', {
                scrollLeft, scrollTop, maxScrollX, maxScrollY,
                scrollRatioX, scrollRatioY,
                maxMoveX, maxMoveY,
                scaledWidth, scaledHeight,
                viewportWidth, viewportHeight,
                offsetX, offsetY
            });
        }

        const viewportX = offsetX + (scrollRatioX * maxMoveX);
        const viewportY = offsetY + (scrollRatioY * maxMoveY);

        // Update viewport element
        this.navigatorViewport.style.left = viewportX + 'px';
        this.navigatorViewport.style.top = viewportY + 'px';
        this.navigatorViewport.style.width = viewportWidth + 'px';
        this.navigatorViewport.style.height = viewportHeight + 'px';
    }

    setupNavigatorViewport() {
        let dragging = false;
        let dragStartX = 0;
        let dragStartY = 0;

        this.navigatorViewport.addEventListener('mousedown', (e) => {
            e.preventDefault();
            dragging = true;
            dragStartX = e.clientX;
            dragStartY = e.clientY;
            this.navigatorViewport.style.cursor = 'move';
        });

        document.addEventListener('mousemove', (e) => {
            if (!dragging) return;

            const deltaX = e.clientX - dragStartX;
            const deltaY = e.clientY - dragStartY;

            // Simple approach: move the scroll directly proportional to mouse movement
            const canvasWrapper = document.getElementById('canvasWrapper');
            const navigatorRect = this.navigatorCanvas.getBoundingClientRect();

            // Calculate how much we can scroll in total
            const maxScrollX = canvasWrapper.scrollWidth - canvasWrapper.clientWidth;
            const maxScrollY = canvasWrapper.scrollHeight - canvasWrapper.clientHeight;

            // Convert mouse movement to scroll movement
            // If mouse moves across full navigator width, scroll should move the full scrollable amount
            const scrollMoveX = (deltaX / navigatorRect.width) * maxScrollX;
            const scrollMoveY = (deltaY / navigatorRect.height) * maxScrollY;

            // Move the canvas viewport
            this.panCanvas(scrollMoveX, scrollMoveY);

            dragStartX = e.clientX;
            dragStartY = e.clientY;
        });

        document.addEventListener('mouseup', () => {
            if (dragging) {
                dragging = false;
                this.navigatorViewport.style.cursor = 'default';
            }
        });
    }

    panCanvas(deltaX, deltaY) {
        // Get canvas wrapper to pan the view
        const canvasWrapper = document.getElementById('canvasWrapper');
        if (!canvasWrapper) return;

        // Get current scroll position
        const currentScrollLeft = canvasWrapper.scrollLeft;
        const currentScrollTop = canvasWrapper.scrollTop;

        // Calculate new scroll position
        const newScrollLeft = currentScrollLeft + deltaX;
        const newScrollTop = currentScrollTop + deltaY;

        // Apply the pan
        canvasWrapper.scrollLeft = newScrollLeft;
        canvasWrapper.scrollTop = newScrollTop;
        
        // Update offset properties for coordinate system
        this.offsetX = -newScrollLeft;
        this.offsetY = -newScrollTop;

        // Update navigator viewport after panning
        this.updateNavigatorViewport();
    }

    copySelection() {
        // Only copy if there's an active selection with content
        if (!this.toolsManager || !this.toolsManager.selectedContent || !this.toolsManager.selectionBounds) {
            this.showStatus('No selection to copy');
            return;
        }

        // Clone the selected content to clipboard
        const clonedCanvas = document.createElement('canvas');
        clonedCanvas.width = this.toolsManager.selectedContent.width;
        clonedCanvas.height = this.toolsManager.selectedContent.height;
        const ctx = clonedCanvas.getContext('2d');
        
        // Check if selection has border radius
        const borderRadius = this.toolsManager.selection.borderRadius;
        if (borderRadius && (borderRadius.tl > 0 || borderRadius.tr > 0 || borderRadius.bl > 0 || borderRadius.br > 0)) {
            // Apply rounded clipping mask
            this.createRoundedClip(ctx, 0, 0, clonedCanvas.width, clonedCanvas.height, borderRadius);
        }
        
        ctx.drawImage(this.toolsManager.selectedContent, 0, 0);

        // Store in clipboard with metadata including position and border radius
        this.clipboard = {
            canvas: clonedCanvas,
            width: clonedCanvas.width,
            height: clonedCanvas.height,
            x: this.toolsManager.selectionBounds.x,
            y: this.toolsManager.selectionBounds.y,
            borderRadius: borderRadius ? { ...borderRadius } : null,
            type: 'selection'
        };

        this.showStatus(`Copied selection (${clonedCanvas.width}×${clonedCanvas.height})`);
    }

    createRoundedClip(ctx, x, y, width, height, radius) {
        // Constrain radii to reasonable values
        const maxRadius = Math.min(width, height) / 2;
        const r = {
            tl: Math.min(radius.tl || 0, maxRadius),
            tr: Math.min(radius.tr || 0, maxRadius),
            bl: Math.min(radius.bl || 0, maxRadius),
            br: Math.min(radius.br || 0, maxRadius)
        };
        
        ctx.beginPath();
        ctx.moveTo(x + r.tl, y);
        ctx.lineTo(x + width - r.tr, y);
        ctx.quadraticCurveTo(x + width, y, x + width, y + r.tr);
        ctx.lineTo(x + width, y + height - r.br);
        ctx.quadraticCurveTo(x + width, y + height, x + width - r.br, y + height);
        ctx.lineTo(x + r.bl, y + height);
        ctx.quadraticCurveTo(x, y + height, x, y + height - r.bl);
        ctx.lineTo(x, y + r.tl);
        ctx.quadraticCurveTo(x, y, x + r.tl, y);
        ctx.closePath();
        ctx.clip();
    }

    deleteSelection() {
        if (!this.toolsManager || !this.toolsManager.selectionBounds) {
            return;
        }

        const currentLayer = this.layers[this.currentLayerIndex];
        if (!currentLayer || currentLayer.locked) {
            this.showStatus('Cannot delete from locked layer');
            return;
        }

        const bounds = this.toolsManager.selectionBounds;
        const layerCtx = currentLayer.canvas.getContext('2d');

        // Convert canvas coordinates to layer coordinates
        const layerX = bounds.x - currentLayer.x;
        const layerY = bounds.y - currentLayer.y;

        // Clear the selected area (make it transparent)
        layerCtx.clearRect(layerX, layerY, bounds.width, bounds.height);

        this.saveHistory();
        this.renderCanvas();
        this.updateLayersList();
        this.showStatus('Selection deleted');
    }

    setupClipboard() {
        document.addEventListener('paste', async (e) => {
            e.preventDefault();
            const items = e.clipboardData.items;

            for (let item of items) {
                if (item.type.indexOf('image') !== -1) {
                    const blob = item.getAsFile();
                    const reader = new FileReader();

                    reader.onload = (event) => {
                        const img = new Image();
                        img.onload = () => {
                            this.createLayerFromImage(img, 'Pasted Layer');
                        };
                        img.src = event.target.result;
                    };

                    reader.readAsDataURL(blob);
                    break;
                }
            }
        });
    }

    async pasteFromClipboard() {
        // First check for internal clipboard (selection)
        if (this.clipboard && this.clipboard.type === 'selection') {
            // Calculate a small offset for visibility (10 pixels)
            const offsetX = 10;
            const offsetY = 10;
            const pasteX = this.clipboard.x + offsetX;
            const pasteY = this.clipboard.y + offsetY;

            // Create the new layer at the slightly offset position
            this.createLayerFromCanvas(this.clipboard.canvas, 'Pasted Selection', pasteX, pasteY);

            // Automatically switch to selection tool and create selection for the new layer
            this.selectTool('select');

            // Create a selection for the pasted content - at the ACTUAL layer position
            if (this.toolsManager) {
                // The selection should be exactly where the layer is visible
                this.toolsManager.selectionBounds = {
                    x: pasteX,  // Where the layer actually is
                    y: pasteY,  // Where the layer actually is
                    width: this.clipboard.width,
                    height: this.clipboard.height
                };

                // Store the content from clipboard (this is correct)
                const tempCanvas = document.createElement('canvas');
                tempCanvas.width = this.clipboard.width;
                tempCanvas.height = this.clipboard.height;
                const tempCtx = tempCanvas.getContext('2d');
                tempCtx.drawImage(this.clipboard.canvas, 0, 0);
                this.toolsManager.selectedContent = tempCanvas;

                // Set content position to match where the layer actually is
                this.toolsManager.contentPosition = {
                    x: pasteX,
                    y: pasteY
                };

                // Set original selection bounds to where the content actually is now
                this.toolsManager.originalSelectionBounds = {
                    x: pasteX,
                    y: pasteY,
                    width: this.clipboard.width,
                    height: this.clipboard.height
                };

                // Create visual selection if it doesn't exist
                if (!this.toolsManager.selection) {
                    this.toolsManager.selection = document.createElement('div');
                    this.toolsManager.selection.style.position = 'absolute';
                    this.toolsManager.selection.style.border = '1px dashed #000';
                    this.toolsManager.selection.style.pointerEvents = 'none';
                    this.toolsManager.selection.className = 'selection-box';
                    document.getElementById('canvasWrapper').appendChild(this.toolsManager.selection);
                }

                // Update the visual selection
                this.toolsManager.updateSelectionVisual();

                // Update the transform handles
                if (this.toolsManager.updateSelectionHandles) {
                    this.toolsManager.updateSelectionHandles();
                }

            }

            this.showStatus(`Pasted selection as new layer (${this.clipboard.width}×${this.clipboard.height})`);
            return;
        }

        // Fallback to system clipboard
        try {
            const clipboardItems = await navigator.clipboard.read();
            for (const item of clipboardItems) {
                for (const type of item.types) {
                    if (type.startsWith('image/')) {
                        const blob = await item.getType(type);
                        const reader = new FileReader();

                        reader.onload = (event) => {
                            const img = new Image();
                            img.onload = () => {
                                this.createLayerFromImage(img, 'Pasted Layer');
                            };
                            img.src = event.target.result;
                        };

                        reader.readAsDataURL(blob);
                        return;
                    }
                }
            }
            this.showStatus('No image found in clipboard');
        } catch (err) {
            this.showStatus('Failed to read clipboard');
            console.log('Failed to read clipboard:', err);
        }
    }

    setupDragAndDrop() {
        const dropZone = document.getElementById('dropZone');

        // Only show drop zone when dragging files from outside the browser
        document.addEventListener('dragover', (e) => {
            // Check if we're dragging files (not canvas content)
            if (e.dataTransfer && e.dataTransfer.types && e.dataTransfer.types.includes('Files')) {
                e.preventDefault();
                dropZone.classList.remove('hidden');
            }
        });

        document.addEventListener('dragleave', (e) => {
            if (e.clientX === 0 && e.clientY === 0) {
                dropZone.classList.add('hidden');
            }
        });

        document.addEventListener('drop', (e) => {
            e.preventDefault();
            dropZone.classList.add('hidden');

            const files = e.dataTransfer.files;
            if (files.length > 0 && files[0].type.startsWith('image/')) {
                this.loadImageFile(files[0]);
            }
        });

        document.getElementById('fileInput').addEventListener('change', (e) => {
            if (e.target.files.length > 0) {
                this.loadImageFile(e.target.files[0]);
            }
        });

        // Prevent canvas from being draggable
        this.canvas.addEventListener('selectstart', (e) => e.preventDefault());
        this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    setupHelpPopup() {
        const helpMenu = document.getElementById('helpMenu');
        const helpPopup = document.getElementById('helpPopup');
        const closeHelp = document.getElementById('closeHelp');

        // Open help popup when clicking Help menu
        helpMenu.addEventListener('click', () => {
            helpPopup.classList.remove('hidden');
        });

        // Close help popup when clicking close button
        closeHelp.addEventListener('click', () => {
            helpPopup.classList.add('hidden');
        });

        // Close help popup when clicking outside content area
        helpPopup.addEventListener('click', (e) => {
            if (e.target === helpPopup) {
                helpPopup.classList.add('hidden');
            }
        });

        // Close help popup with Escape key
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !helpPopup.classList.contains('hidden')) {
                helpPopup.classList.add('hidden');
                e.preventDefault();
            }
        });
    }

    setupSelectMenu() {
        const selectMenu = document.getElementById('selectMenu');
        
        selectMenu.addEventListener('click', (e) => {
            e.preventDefault();
            this.showSelectMenu(e);
        });
    }

    showSelectMenu(e) {
        // Remove existing menu if any
        const existingMenu = document.querySelector('.context-menu');
        if (existingMenu) {
            existingMenu.remove();
        }

        const selectMenu = document.createElement('div');
        selectMenu.className = 'context-menu';
        selectMenu.style.left = e.target.offsetLeft + 'px';
        selectMenu.style.top = (e.target.offsetTop + e.target.offsetHeight) + 'px';
        selectMenu.style.zIndex = '2000';
        
        selectMenu.innerHTML = `
            <div class="menu-option" data-action="select-all">Select All</div>
            <div class="menu-option" data-action="deselect">Deselect</div>
            <div class="menu-option" data-action="inverse">Inverse</div>
            <div class="menu-separator"></div>
            <div class="menu-option" data-action="border-radius">Border Radius...</div>
        `;
        
        document.body.appendChild(selectMenu);
        
        selectMenu.querySelectorAll('.menu-option').forEach(option => {
            option.addEventListener('click', (e) => {
                selectMenu.remove();
                this.handleSelectMenuAction(e.target.dataset.action);
            });
        });
        
        // Close menu when clicking outside
        setTimeout(() => {
            document.addEventListener('click', () => selectMenu.remove(), { once: true });
        }, 0);
    }

    handleSelectMenuAction(action) {
        switch(action) {
            case 'select-all':
                this.selectAll();
                break;
            case 'deselect':
                this.deselect();
                break;
            case 'inverse':
                this.inverseSelection();
                break;
            case 'border-radius':
                if (this.borderRadiusManager) {
                    this.borderRadiusManager.open();
                } else {
                    this.showStatus('Border Radius feature not available');
                }
                break;
        }
    }

    selectAll() {
        if (this.toolsManager) {
            // Create selection element if it doesn't exist
            if (!this.toolsManager.selectionElement) {
                this.toolsManager.createSelectionElement();
            }
            
            this.toolsManager.selection.active = true;
            this.toolsManager.selection.startX = 0;
            this.toolsManager.selection.startY = 0;
            this.toolsManager.selection.endX = this.canvas.width;
            this.toolsManager.selection.endY = this.canvas.height;
            this.toolsManager.updateSelectionDisplay();
            this.showStatus('All selected');
        }
    }

    deselect() {
        if (this.toolsManager) {
            this.toolsManager.cancelSelection();
            this.showStatus('Selection cleared');
        }
    }

    inverseSelection() {
        this.showStatus('Inverse selection not implemented yet');
    }

    loadImageFile(file) {
        console.log('Loading image file:', file.name);
        
        // Extract and store original file format
        const extension = file.name.split('.').pop().toLowerCase();
        let originalFormat = 'png'; // default
        switch(extension) {
            case 'jpg':
            case 'jpeg':
                originalFormat = 'jpg';
                break;
            case 'webp':
                originalFormat = 'webp';
                break;
            case 'png':
            default:
                originalFormat = 'png';
                break;
        }
        
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                console.log('Image loaded, calling resetAndLoadImage');
                // Reset everything when loading a new image
                this.resetAndLoadImage(img, file.name, originalFormat);
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    }

    resetAndLoadImage(img, name, originalFormat = 'png') {
        console.log('resetAndLoadImage called with:', name, img.width, 'x', img.height);
        console.log('Layers before reset:', this.layers.length);
        
        // Store original file info
        this.originalFileName = name;
        this.originalFormat = originalFormat;

        // Clear the main canvas first
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        // Reset all state
        this.layers = [];
        this.currentLayerIndex = 0;
        this.history = [];
        this.historyStep = -1;
        this.zoom = 1;
        this.hasChanges = false;
        this.clipboard = null; // Clear clipboard too

        // Cancel any active text editor
        if (this.activeTextEditor) {
            this.cancelTextEdit();
        }

        // Reset tool state
        if (this.toolsManager) {
            this.toolsManager.cancelSelection();
            this.toolsManager.clearCropArea();
        }

        // Hide transform handles if visible
        const transformHandles = document.getElementById('transformHandles');
        if (transformHandles) {
            transformHandles.classList.add('hidden');
        }

        // Adjust canvas size to match image
        this.canvas.width = img.width;
        this.canvas.height = img.height;

        // Clear canvas to ensure it's clean (transparent)
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        // Update canvas dimensions display
        document.getElementById('canvasWidth').textContent = img.width;
        document.getElementById('canvasHeight').textContent = img.height;

        // Create the layer with the image
        const layer = {
            id: Date.now(),
            name: name || 'Background',
            canvas: document.createElement('canvas'),
            visible: true,
            opacity: 100,
            blendMode: 'normal',
            locked: false,
            x: 0,
            y: 0,
            width: img.width,
            height: img.height,
            rotation: 0,
            scale: { x: 1, y: 1 }
        };

        layer.canvas.width = img.width;
        layer.canvas.height = img.height;
        const ctx = layer.canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);

        this.layers = [layer]; // Ensure it's a new array with only this layer
        this.currentLayerIndex = 0;

        // Reset zoom
        this.setZoom(1);

        // Reset scroll position
        const canvasWrapper = document.getElementById('canvasWrapper');
        canvasWrapper.scrollLeft = 0;
        canvasWrapper.scrollTop = 0;

        // Update UI - order matters here
        this.renderCanvas();  // Render first to show the new image
        this.updateLayersList();
        this.updateHistoryList();
        this.saveHistory();
        this.updateNavigator();

        console.log('Layers after reset:', this.layers.length);
        console.log('Reset complete!');

        this.showStatus(`Loaded image: ${name} (${img.width}×${img.height})`);
    }

    createLayerFromImage(img, name) {
        const layer = {
            id: Date.now(),
            name: name || `Layer ${this.layers.length}`,
            canvas: document.createElement('canvas'),
            visible: true,
            opacity: 100,
            blendMode: 'normal',
            locked: false,
            x: 0, // Don't center, just place at 0,0
            y: 0, // Don't center, just place at 0,0
            width: img.width,
            height: img.height,
            rotation: 0,
            scale: { x: 1, y: 1 }
        };

        layer.canvas.width = img.width;
        layer.canvas.height = img.height;
        const ctx = layer.canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);

        this.layers.push(layer);
        this.currentLayerIndex = this.layers.length - 1;
        this.saveHistory();
        this.updateLayersList();
        this.renderCanvas();

        // In PS 3.0, images loaded without auto-transform
        this.showStatus(`Layer "${name}" created`);
    }

    createLayerFromCanvas(sourceCanvas, name, x = 0, y = 0) {
        const layer = {
            id: Date.now(),
            name: name || `Layer ${this.layers.length}`,
            canvas: document.createElement('canvas'),
            visible: true,
            opacity: 100,
            blendMode: 'normal',
            locked: false,
            x: x,
            y: y,
            width: sourceCanvas.width,
            height: sourceCanvas.height,
            rotation: 0,
            scale: { x: 1, y: 1 }
        };

        layer.canvas.width = sourceCanvas.width;
        layer.canvas.height = sourceCanvas.height;
        const ctx = layer.canvas.getContext('2d');
        ctx.drawImage(sourceCanvas, 0, 0);

        this.layers.push(layer);
        this.currentLayerIndex = this.layers.length - 1;
        this.saveHistory();
        this.updateLayersList();
        this.renderCanvas();

        this.showStatus(`Layer "${name}" created`);
    }

    createNewLayer() {
        const layer = {
            id: Date.now(),
            name: `Layer ${this.layers.length}`,
            canvas: document.createElement('canvas'),
            visible: true,
            opacity: 100,
            blendMode: 'normal',
            locked: false,
            x: 0,
            y: 0,
            width: this.canvas.width,
            height: this.canvas.height,
            rotation: 0,
            scale: { x: 1, y: 1 }
        };

        layer.canvas.width = this.canvas.width;
        layer.canvas.height = this.canvas.height;

        this.layers.push(layer);
        this.currentLayerIndex = this.layers.length - 1;
        this.saveHistory();
        this.updateLayersList();
        this.renderCanvas();
    }

    deleteCurrentLayer() {
        if (this.layers.length > 1) {
            this.layers.splice(this.currentLayerIndex, 1);
            if (this.currentLayerIndex >= this.layers.length) {
                this.currentLayerIndex = this.layers.length - 1;
            }
            this.saveHistory();
            this.updateLayersList();
            this.renderCanvas();
        }
    }

    flattenImage() {
        const flatCanvas = document.createElement('canvas');
        flatCanvas.width = this.canvas.width;
        flatCanvas.height = this.canvas.height;
        const flatCtx = flatCanvas.getContext('2d');

        flatCtx.fillStyle = '#ffffff';
        flatCtx.fillRect(0, 0, flatCanvas.width, flatCanvas.height);

        this.layers.forEach(layer => {
            if (layer.visible) {
                flatCtx.save();
                flatCtx.globalAlpha = layer.opacity / 100;
                flatCtx.globalCompositeOperation = this.getCompositeOperation(layer.blendMode);
                flatCtx.translate(layer.x + layer.width / 2, layer.y + layer.height / 2);
                flatCtx.rotate(layer.rotation * Math.PI / 180);
                flatCtx.scale(layer.scale.x, layer.scale.y);
                flatCtx.drawImage(layer.canvas, -layer.width / 2, -layer.height / 2);
                flatCtx.restore();
            }
        });

        this.layers = [{
            id: Date.now(),
            name: 'Flattened',
            canvas: flatCanvas,
            visible: true,
            opacity: 100,
            blendMode: 'normal',
            locked: false,
            x: 0,
            y: 0,
            width: flatCanvas.width,
            height: flatCanvas.height,
            rotation: 0,
            scale: { x: 1, y: 1 }
        }];

        this.currentLayerIndex = 0;
        this.saveHistory();
        this.updateLayersList();
        this.renderCanvas();
    }

    getCompositeOperation(blendMode) {
        const modes = {
            'normal': 'source-over',
            'multiply': 'multiply',
            'screen': 'screen',
            'overlay': 'overlay',
            'soft-light': 'soft-light',
            'hard-light': 'hard-light'
        };
        return modes[blendMode] || 'source-over';
    }

    renderComposite(targetCtx) {
        if (!targetCtx) return;

        targetCtx.clearRect(0, 0, targetCtx.canvas.width, targetCtx.canvas.height);

        // Render all visible layers
        this.layers.forEach(layer => {
            if (layer.visible && layer.opacity > 0) {
                targetCtx.save();
                targetCtx.globalAlpha = layer.opacity / 100;
                targetCtx.globalCompositeOperation = this.getCompositeOperation(layer.blendMode);
                targetCtx.drawImage(layer.canvas, layer.x, layer.y, layer.width * layer.scale.x, layer.height * layer.scale.y);
                targetCtx.restore();
            }
        });
    }

    renderCanvas() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        // Check if any layers are visible AND have actual content
        let hasVisibleContent = false;
        for (const layer of this.layers) {
            if (layer.visible) {
                // Check if layer has any non-transparent pixels
                const layerCtx = layer.canvas.getContext('2d');
                const imageData = layerCtx.getImageData(0, 0, layer.canvas.width, layer.canvas.height);

                for (let i = 3; i < imageData.data.length; i += 4) {
                    if (imageData.data[i] > 0) {
                        hasVisibleContent = true;
                        break;
                    }
                }
                if (hasVisibleContent) break;
            }
        }

        if (hasVisibleContent) {
            // If there are visible layers with content, use white background
            this.ctx.fillStyle = '#ffffff';
            this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        } else {
            // If no visible content, draw transparency grid
            this.drawTransparencyGrid(this.ctx, this.canvas.width, this.canvas.height);
        }

        this.layers.forEach((layer, index) => {
            if (layer.visible) {
                this.ctx.save();
                this.ctx.globalAlpha = layer.opacity / 100;
                this.ctx.globalCompositeOperation = this.getCompositeOperation(layer.blendMode);

                if (layer.rotation !== 0 || layer.scale.x !== 1 || layer.scale.y !== 1) {
                    this.ctx.translate(layer.x + layer.width * layer.scale.x / 2, layer.y + layer.height * layer.scale.y / 2);
                    this.ctx.rotate(layer.rotation * Math.PI / 180);
                    this.ctx.scale(layer.scale.x, layer.scale.y);
                    this.ctx.drawImage(layer.canvas, -layer.width / 2, -layer.height / 2);
                } else {
                    this.ctx.drawImage(layer.canvas, layer.x, layer.y, layer.width * layer.scale.x, layer.height * layer.scale.y);
                }

                this.ctx.restore();
            }
        });

        // Update navigator when canvas changes
        if (this.navigatorCtx) {
            this.updateNavigator();
        }
    }

    handleMouseDown(e) {
        const canvasWrapper = document.getElementById('canvasWrapper');
        const wrapperRect = canvasWrapper.getBoundingClientRect();
        const zoom = this.zoom || 1;

        // Get coordinates relative to wrapper, then account for canvas position within wrapper
        const wrapperX = e.clientX - wrapperRect.left;
        const wrapperY = e.clientY - wrapperRect.top;

        // Calculate canvas position within wrapper (centered)
        const canvasOffsetX = (wrapperRect.width - this.canvas.width * zoom) / 2;
        const canvasOffsetY = (wrapperRect.height - this.canvas.height * zoom) / 2;

        // Final coordinates on the actual canvas
        const x = (wrapperX - canvasOffsetX) / zoom;
        const y = (wrapperY - canvasOffsetY) / zoom;

        // Auto-commit any active selection when clicking with non-select tools
        if (this.toolsManager && this.toolsManager.selectedContent && this.toolsManager.hasBeenMoved && this.currentTool !== 'select') {
            this.toolsManager.commitSelection();
        }

        // If text editor is active and Cmd/Ctrl is pressed, start text drag
        if (this.activeTextEditor && (e.metaKey || e.ctrlKey)) {
            this.startTextDragImmediate(e);
            return;
        }

        // Check if Command/Ctrl is pressed for quick move
        // But don't activate if selection tool is active (it has its own Cmd behavior)
        // or if text editor is active (to avoid moving layer during text editing)
        if ((e.metaKey || e.ctrlKey) && this.currentTool !== 'select' && !this.activeTextEditor) {
            const layer = this.layers[this.currentLayerIndex];
            if (layer && !layer.locked) {
                this.quickMoving = true;
                this.quickMoveStartX = x - layer.x;
                this.quickMoveStartY = y - layer.y;
                this.canvas.style.cursor = 'move';
                return;
            }
        }

        this.isDrawing = true;
        this.lastX = x;
        this.lastY = y;

        if (this.currentTool === 'brush' || this.currentTool === 'eraser') {
            this.startDrawing(x, y);
        } else if (this.currentTool === 'text') {
            this.addText(x, y);
        }
    }

    handleMouseMove(e) {
        const canvasWrapper = document.getElementById('canvasWrapper');
        const wrapperRect = canvasWrapper.getBoundingClientRect();
        const zoom = this.zoom || 1;

        // Get coordinates relative to wrapper, then account for canvas position within wrapper
        const wrapperX = e.clientX - wrapperRect.left;
        const wrapperY = e.clientY - wrapperRect.top;

        // Calculate canvas position within wrapper (centered)
        const canvasOffsetX = (wrapperRect.width - this.canvas.width * zoom) / 2;
        const canvasOffsetY = (wrapperRect.height - this.canvas.height * zoom) / 2;

        // Final coordinates on the actual canvas
        const x = (wrapperX - canvasOffsetX) / zoom;
        const y = (wrapperY - canvasOffsetY) / zoom;

        document.getElementById('cursorX').textContent = Math.round(x);
        document.getElementById('cursorY').textContent = Math.round(y);

        // Handle quick move with Command/Ctrl
        if (this.quickMoving) {
            const layer = this.layers[this.currentLayerIndex];
            if (layer) {
                layer.x = x - this.quickMoveStartX;
                layer.y = y - this.quickMoveStartY;
                this.renderCanvas();
                if (this.transform) {
                    this.updateTransformHandles();
                }
            }
            return;
        }

        // Update cursor if Command/Ctrl is pressed
        // But not for selection tool (it manages its own cursor)
        if ((e.metaKey || e.ctrlKey) && !this.isDrawing && this.currentTool !== 'select') {
            this.canvas.style.cursor = 'move';
        } else if (!this.isDrawing) {
            this.updateCursor();
        }

        if (this.isDrawing) {
            if (this.currentTool === 'brush' || this.currentTool === 'eraser') {
                this.draw(x, y);
            }
        }
    }

    handleMouseUp(e) {
        if (this.quickMoving) {
            this.quickMoving = false;
            this.updateCursor();
            this.saveHistory();
            return;
        }

        if (this.isDrawing) {
            this.isDrawing = false;
            this.saveHistory();
        }
    }

    handleDoubleClick(e) {
        // Double click to apply transform like in Photoshop 3.0
        if (this.transform) {
            this.applyTransform();
            this.showStatus('Transform applied');
        }
    }

    startDrawing(x, y) {
        const layer = this.layers[this.currentLayerIndex];
        if (!layer || layer.locked) return;

        console.log('startDrawing - Layer before:', layer.name);
        console.log('Layer canvas size:', layer.canvas.width, 'x', layer.canvas.height);

        const ctx = layer.canvas.getContext('2d');

        // Check if layer is empty before drawing
        const beforeImageData = ctx.getImageData(0, 0, layer.canvas.width, layer.canvas.height);
        let transparentPixels = 0;
        for (let i = 3; i < beforeImageData.data.length; i += 4) {
            if (beforeImageData.data[i] === 0) transparentPixels++;
        }
        console.log('Before drawing - transparent pixels:', transparentPixels, 'of', beforeImageData.data.length / 4);
        ctx.globalCompositeOperation = this.currentTool === 'eraser' ? 'destination-out' : 'source-over';
        ctx.globalAlpha = this.toolSettings[this.currentTool].opacity / 100;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = this.toolSettings[this.currentTool === 'eraser' ? 'eraser' : 'brush'].size;
        ctx.strokeStyle = this.toolSettings.brush.color;

        ctx.beginPath();
        ctx.moveTo(x - layer.x, y - layer.y);
    }

    draw(x, y) {
        const layer = this.layers[this.currentLayerIndex];
        if (!layer || layer.locked) return;

        const ctx = layer.canvas.getContext('2d');
        ctx.lineTo(x - layer.x, y - layer.y);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x - layer.x, y - layer.y);

        this.renderCanvas();
    }

    addText(x, y) {
        // If there's already an active text editor, commit it first
        if (this.activeTextEditor) {
            this.commitTextEdit();
        }

        const layer = this.layers[this.currentLayerIndex];
        if (!layer || layer.locked) return;

        // Create the inline text editor
        this.createTextEditor(x, y);
    }

    createTextEditor(x, y) {
        this.activeTextEditor = {
            x: x,
            y: y,
            text: '',
            lines: [''],
            cursorLine: 0,
            cursorPos: 0,
            element: null,
            cursorElement: null
        };

        // Create invisible textarea for text input
        const textarea = document.createElement('textarea');
        textarea.style.cssText = `
            position: fixed;
            left: -9999px;
            top: -9999px;
            opacity: 0;
            width: 1px;
            height: 1px;
            border: none;
            outline: none;
            resize: none;
            z-index: 9999;
        `;
        // Prevent textarea from losing focus
        textarea.setAttribute('tabindex', '0');
        document.body.appendChild(textarea);
        this.activeTextEditor.element = textarea;

        // Create cursor element
        const cursor = document.createElement('div');
        cursor.className = 'text-cursor';
        cursor.style.cssText = `
            position: absolute;
            width: 1px;
            height: ${this.toolSettings.text.size}px;
            background: black;
            pointer-events: none;
            z-index: 1000;
        `;
        document.getElementById('canvasWrapper').appendChild(cursor);
        this.activeTextEditor.cursorElement = cursor;

        // Position the cursor
        this.updateTextCursor();

        // Focus the textarea to capture keyboard input
        textarea.focus();

        // Prevent textarea from losing focus during text editing
        textarea.addEventListener('blur', (e) => {
            if (!this.activeTextEditor) return;

            // Check if focus moved to a text control element
            const focusedElement = document.activeElement;
            const isTextControl =
                focusedElement && (
                    focusedElement.id === 'fontFamily' ||
                    focusedElement.id === 'fontSize' ||
                    focusedElement.id === 'fontBold' ||
                    focusedElement.id === 'fontItalic' ||
                    focusedElement.id === 'colorPicker' ||
                    focusedElement.closest('#textProperties') ||
                    focusedElement.tagName === 'SELECT' ||
                    (focusedElement.tagName === 'INPUT' && focusedElement.type === 'number') ||
                    (focusedElement.tagName === 'INPUT' && focusedElement.type === 'checkbox') ||
                    (focusedElement.tagName === 'INPUT' && focusedElement.type === 'color')
                );

            // Only reclaim focus if it didn't go to a text control
            if (!isTextControl && !this.textDragging) {
                setTimeout(() => {
                    if (this.activeTextEditor && document.activeElement !== textarea) {
                        // Double check that focus didn't go to a text control in the meantime
                        const currentFocus = document.activeElement;
                        const isCurrentlyTextControl =
                            currentFocus && (
                                currentFocus.id === 'fontFamily' ||
                                currentFocus.id === 'fontSize' ||
                                currentFocus.id === 'fontBold' ||
                                currentFocus.id === 'fontItalic' ||
                                currentFocus.id === 'colorPicker' ||
                                currentFocus.closest('#textProperties') ||
                                currentFocus.tagName === 'SELECT' ||
                                (currentFocus.tagName === 'INPUT' && currentFocus.type === 'number') ||
                                (currentFocus.tagName === 'INPUT' && currentFocus.type === 'checkbox') ||
                                (currentFocus.tagName === 'INPUT' && currentFocus.type === 'color')
                            );

                        if (!isCurrentlyTextControl) {
                            textarea.focus();
                        }
                    }
                }, 10);
            }
        });

        // Add event listeners
        this.setupTextEventListeners();

        // Show initial cursor
        this.renderTextPreview();
    }

    setupTextEventListeners() {
        const textarea = this.activeTextEditor.element;

        // Handle text input
        textarea.addEventListener('input', (e) => {
            this.activeTextEditor.text = textarea.value;
            this.activeTextEditor.lines = textarea.value.split('\n');
            this.renderTextPreview();
        });

        // Handle key navigation
        textarea.addEventListener('keydown', (e) => {
            switch (e.key) {
                case 'Escape':
                    e.preventDefault();
                    this.commitTextEdit();
                    break;
                case 'Enter':
                    // Allow default behavior (textarea handles newlines)
                    setTimeout(() => {
                        this.activeTextEditor.lines = textarea.value.split('\n');
                        this.updateTextCursor();
                        this.renderTextPreview();
                    }, 0);
                    break;
                case 'ArrowUp':
                case 'ArrowDown':
                case 'ArrowLeft':
                case 'ArrowRight':
                    // Check if Cmd/Ctrl is pressed for text movement
                    if (e.metaKey || e.ctrlKey) {
                        e.preventDefault();
                        this.moveTextWithKeyboard(e.key);
                    } else {
                        // Allow default behavior for cursor navigation, then update cursor
                        setTimeout(() => {
                            this.updateTextCursorFromTextarea();
                            this.updateTextCursor();
                        }, 0);
                    }
                    break;
                case 'Home':
                case 'End':
                    // Allow default behavior, then update cursor
                    setTimeout(() => {
                        this.updateTextCursorFromTextarea();
                        this.updateTextCursor();
                    }, 0);
                    break;
            }
        });

        // Handle clicks outside to commit (with delay to allow other handlers to process first)
        document.addEventListener('click', (e) => {
            // Small delay to let other click handlers execute first
            setTimeout(() => {
                this.handleTextEditorClick(e);
            }, 1);
        });

        // Handle tool change to commit
        this.textToolChangeHandler = () => {
            if (this.activeTextEditor) {
                this.commitTextEdit();
            }
        };
    }

    handleTextEditorClick = (e) => {
        if (!this.activeTextEditor) return;

        // Ignore clicks immediately after finishing drag to prevent unwanted repositioning
        if (this.justFinishedDragging) {
            return;
        }

        // Don't commit if clicking on canvas (allow repositioning)
        const canvas = document.getElementById('mainCanvas');
        const canvasWrapper = document.getElementById('canvasWrapper');

        if (e.target === canvas) {
            // For canvas clicks, we only handle normal repositioning here
            // Cmd+drag is handled in handleMouseDown
            if (!(e.metaKey || e.ctrlKey)) {
                // Simple repositioning without drag
                const rect = canvas.getBoundingClientRect();
                const zoom = this.zoom || 1;
                const x = (e.clientX - rect.left) / zoom;
                const y = (e.clientY - rect.top) / zoom;

                this.activeTextEditor.x = x;
                this.activeTextEditor.y = y;
                this.updateTextCursor();
                this.renderTextPreview();
            }
            return;
        }

        // Check if clicking on text controls - be very specific
        const clickedElement = e.target;
        const isOnTextControls =
            // Direct control elements
            clickedElement.id === 'fontFamily' ||
            clickedElement.id === 'fontSize' ||
            clickedElement.id === 'fontBold' ||
            clickedElement.id === 'fontItalic' ||
            clickedElement.id === 'colorPicker' ||
            // Parent containers
            clickedElement.closest('#textProperties') ||
            clickedElement.closest('.property-group') ||
            clickedElement.closest('.color-boxes') ||
            clickedElement.closest('.color-picker-container') ||
            // Input spinners and dropdown elements
            clickedElement.tagName === 'OPTION' ||
            (clickedElement.tagName === 'INPUT' && clickedElement.type === 'number') ||
            (clickedElement.tagName === 'INPUT' && clickedElement.type === 'checkbox') ||
            (clickedElement.tagName === 'INPUT' && clickedElement.type === 'color') ||
            (clickedElement.tagName === 'SELECT') ||
            // Labels that might contain the controls
            (clickedElement.tagName === 'LABEL' && clickedElement.closest('#textProperties'));

        if (!canvasWrapper.contains(e.target) && !isOnTextControls) {
            this.commitTextEdit();
        }
    }

    startTextDrag(e) {
        const canvas = document.getElementById('mainCanvas');
        const rect = canvas.getBoundingClientRect();
        const zoom = this.zoom || 1;

        this.textDragging = true;
        this.textDragStartX = e.clientX;
        this.textDragStartY = e.clientY;
        this.textDragInitialX = this.activeTextEditor.x;
        this.textDragInitialY = this.activeTextEditor.y;

        canvas.style.cursor = 'move';

        // Add temporary mouse move and up listeners
        const handleMouseMove = (moveEvent) => {
            if (!this.textDragging || !this.activeTextEditor) return;

            const deltaX = (moveEvent.clientX - this.textDragStartX) / zoom;
            const deltaY = (moveEvent.clientY - this.textDragStartY) / zoom;

            this.activeTextEditor.x = this.textDragInitialX + deltaX;
            this.activeTextEditor.y = this.textDragInitialY + deltaY;

            this.updateTextCursor();
            this.renderTextPreview();
        };

        const handleMouseUp = () => {
            this.textDragging = false;
            canvas.style.cursor = 'text';

            // Set flag to prevent handleTextEditorClick from processing the next click event
            this.justFinishedDragging = true;
            setTimeout(() => {
                this.justFinishedDragging = false;
            }, 100);

            // Remove temporary listeners
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('mouseup', handleMouseUp);

            // Refocus textarea after dragging
            if (this.activeTextEditor && this.activeTextEditor.element) {
                this.activeTextEditor.element.focus();
            }
        };

        // Add temporary listeners
        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', handleMouseUp);
    }

    startTextDragImmediate(e) {
        const canvas = document.getElementById('mainCanvas');
        const rect = canvas.getBoundingClientRect();
        const zoom = this.zoom || 1;

        this.textDragging = true;
        this.textDragStartX = e.clientX;
        this.textDragStartY = e.clientY;
        this.textDragInitialX = this.activeTextEditor.x;
        this.textDragInitialY = this.activeTextEditor.y;

        canvas.style.cursor = 'move';

        // Add temporary mouse move and up listeners
        const handleMouseMove = (moveEvent) => {
            if (!this.textDragging || !this.activeTextEditor) return;

            const deltaX = (moveEvent.clientX - this.textDragStartX) / zoom;
            const deltaY = (moveEvent.clientY - this.textDragStartY) / zoom;

            this.activeTextEditor.x = this.textDragInitialX + deltaX;
            this.activeTextEditor.y = this.textDragInitialY + deltaY;

            this.updateTextCursor();
            this.renderTextPreview();
        };

        const handleMouseUp = () => {
            this.textDragging = false;
            canvas.style.cursor = 'text';

            // Set flag to prevent handleTextEditorClick from processing the next click event
            this.justFinishedDragging = true;
            setTimeout(() => {
                this.justFinishedDragging = false;
            }, 100);

            // Remove temporary listeners
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('mouseup', handleMouseUp);

            // Refocus textarea after dragging
            if (this.activeTextEditor && this.activeTextEditor.element) {
                this.activeTextEditor.element.focus();
            }
        };

        // Add temporary listeners
        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', handleMouseUp);
    }

    moveTextWithKeyboard(key) {
        if (!this.activeTextEditor) return;

        const moveDistance = 1; // Move 1 pixel at a time for precision

        switch (key) {
            case 'ArrowUp':
                this.activeTextEditor.y -= moveDistance;
                break;
            case 'ArrowDown':
                this.activeTextEditor.y += moveDistance;
                break;
            case 'ArrowLeft':
                this.activeTextEditor.x -= moveDistance;
                break;
            case 'ArrowRight':
                this.activeTextEditor.x += moveDistance;
                break;
        }

        // Update the visual position
        this.updateTextCursor();
        this.renderTextPreview();
    }

    // Method to detect if there's clickable text at given coordinates
    isTextAtPosition(x, y) {
        // This is a simplified implementation
        // In a full implementation, we would analyze the layer content to detect text
        // For now, we'll just return false to allow new text creation
        return false;
    }

    updateTextCursorFromTextarea() {
        const textarea = this.activeTextEditor.element;
        const text = textarea.value;
        const cursorPos = textarea.selectionStart;

        let line = 0;
        let pos = 0;
        let charCount = 0;

        for (let i = 0; i < text.length && charCount < cursorPos; i++) {
            if (text[i] === '\n') {
                line++;
                pos = 0;
            } else {
                pos++;
            }
            charCount++;
        }

        this.activeTextEditor.cursorLine = line;
        this.activeTextEditor.cursorPos = pos;
    }

    updateTextCursor() {
        if (!this.activeTextEditor || !this.activeTextEditor.cursorElement) return;

        const canvasWrapper = document.getElementById('canvasWrapper');
        const canvasRect = this.canvas.getBoundingClientRect();
        const wrapperRect = canvasWrapper.getBoundingClientRect();

        const zoom = this.zoom || 1;
        const fontSize = this.toolSettings.text.size * zoom;

        // Calculate text position on canvas
        const textX = this.activeTextEditor.x * zoom;
        const textY = this.activeTextEditor.y * zoom;

        // Get current line text up to cursor position
        const currentLine = this.activeTextEditor.lines[this.activeTextEditor.cursorLine] || '';
        const textBeforeCursor = currentLine.substring(0, this.activeTextEditor.cursorPos);

        // Measure text width
        this.ctx.font = this.getTextFont();
        const textWidth = this.ctx.measureText(textBeforeCursor).width * zoom;

        // Position cursor
        const cursorX = textX + textWidth;
        const cursorY = textY + (this.activeTextEditor.cursorLine * fontSize * 1.2);

        // Convert to wrapper coordinates
        const offsetX = canvasRect.left - wrapperRect.left;
        const offsetY = canvasRect.top - wrapperRect.top;

        this.activeTextEditor.cursorElement.style.left = (cursorX + offsetX) + 'px';
        this.activeTextEditor.cursorElement.style.top = (cursorY + offsetY - fontSize) + 'px';
        this.activeTextEditor.cursorElement.style.height = fontSize + 'px';
    }

    getTextFont() {
        let fontStr = '';
        if (this.toolSettings.text.italic) fontStr += 'italic ';
        if (this.toolSettings.text.bold) fontStr += 'bold ';
        fontStr += `${this.toolSettings.text.size}px ${this.toolSettings.text.font}`;
        return fontStr;
    }

    renderTextPreview() {
        if (!this.activeTextEditor) return;

        // Re-render canvas to clear previous preview
        this.renderCanvas();

        // Draw the text preview
        this.ctx.save();
        this.ctx.fillStyle = this.toolSettings.text.color;
        this.ctx.font = this.getTextFont();

        const lines = this.activeTextEditor.lines;
        const x = this.activeTextEditor.x;
        const y = this.activeTextEditor.y;
        const lineHeight = this.toolSettings.text.size * 1.2;

        lines.forEach((line, index) => {
            if (line.length > 0) {
                this.ctx.fillText(line, x, y + (index * lineHeight));
            }
        });

        this.ctx.restore();

        // Update cursor position
        this.updateTextCursor();
    }

    commitTextEdit() {
        if (!this.activeTextEditor) return;

        const layer = this.layers[this.currentLayerIndex];
        if (!layer || layer.locked) return;

        const text = this.activeTextEditor.text;
        if (text.trim().length === 0) {
            this.cancelTextEdit();
            return;
        }

        // Draw final text to layer
        const ctx = layer.canvas.getContext('2d');
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = this.toolSettings.text.color;
        ctx.font = this.getTextFont();

        const lines = this.activeTextEditor.lines;
        const x = this.activeTextEditor.x - layer.x;
        const y = this.activeTextEditor.y - layer.y;
        const lineHeight = this.toolSettings.text.size * 1.2;

        lines.forEach((line, index) => {
            if (line.length > 0) {
                ctx.fillText(line, x, y + (index * lineHeight));
            }
        });

        ctx.restore();

        this.saveHistory();
        this.cleanupTextEditor();
        this.renderCanvas();
    }

    cancelTextEdit() {
        this.cleanupTextEditor();
        this.renderCanvas();
    }

    cleanupTextEditor() {
        if (!this.activeTextEditor) return;

        // Remove elements
        if (this.activeTextEditor.element) {
            this.activeTextEditor.element.remove();
        }
        if (this.activeTextEditor.cursorElement) {
            this.activeTextEditor.cursorElement.remove();
        }

        // Remove event listeners - since we wrapped it in a setTimeout, we can't remove it cleanly
        // Instead, we rely on the activeTextEditor check in the handler
        if (this.textToolChangeHandler) {
            // Will be handled when tool changes
        }

        this.activeTextEditor = null;
    }

    selectTool(tool) {
        // Auto-commit any active text editor when changing tools
        if (this.activeTextEditor && tool !== 'text') {
            this.commitTextEdit();
        }

        // Auto-commit any active selection when changing tools
        if (this.toolsManager && this.toolsManager.selectedContent && this.toolsManager.hasBeenMoved && this.currentTool === 'select' && tool !== 'select') {
            this.toolsManager.commitSelection();
        }

        // Clear crop area when changing away from crop tool
        if (this.toolsManager && this.currentTool === 'crop' && tool !== 'crop') {
            this.toolsManager.clearCropArea();
        }

        document.querySelectorAll('.tool').forEach(t => t.classList.remove('active'));
        document.querySelector(`[data-tool="${tool}"]`).classList.add('active');
        this.currentTool = tool;
        this.updateToolProperties();
        this.updateCursor();
    }

    updateToolProperties() {
        document.querySelectorAll('.property-group').forEach(g => g.classList.add('hidden'));

        if (this.currentTool === 'brush' || this.currentTool === 'eraser') {
            document.getElementById('brushProperties').classList.remove('hidden');
        } else if (this.currentTool === 'text') {
            document.getElementById('textProperties').classList.remove('hidden');
        }
    }

    updateCursor() {
        const cursors = {
            'brush': 'crosshair',
            'eraser': 'crosshair',
            'text': 'text',
            'move': 'move',
            'select': 'crosshair',
            'crop': 'crosshair',
            'hand': 'grab'
        };

        this.canvas.style.cursor = cursors[this.currentTool] || 'default';
    }

    generateLayerThumbnail(layer) {
        const thumbnailSize = 24;
        const thumbnailCanvas = document.createElement('canvas');
        thumbnailCanvas.width = thumbnailSize;
        thumbnailCanvas.height = thumbnailSize;
        const thumbCtx = thumbnailCanvas.getContext('2d');

        // Draw transparency grid background
        this.drawTransparencyGrid(thumbCtx, thumbnailSize, thumbnailSize);

        // Find actual content boundaries
        // Create a temporary canvas with willReadFrequently for thumbnail generation
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = layer.canvas.width;
        tempCanvas.height = layer.canvas.height;
        const tempCtx = tempCanvas.getContext('2d', { willReadFrequently: true });
        tempCtx.drawImage(layer.canvas, 0, 0);
        const imageData = tempCtx.getImageData(0, 0, tempCanvas.width, tempCanvas.height);
        const data = imageData.data;

        let minX = layer.canvas.width;
        let minY = layer.canvas.height;
        let maxX = -1;
        let maxY = -1;
        let hasContent = false;

        // Find content boundaries
        for (let y = 0; y < layer.canvas.height; y++) {
            for (let x = 0; x < layer.canvas.width; x++) {
                const alpha = data[(y * layer.canvas.width + x) * 4 + 3];
                if (alpha > 0) {
                    hasContent = true;
                    minX = Math.min(minX, x);
                    minY = Math.min(minY, y);
                    maxX = Math.max(maxX, x);
                    maxY = Math.max(maxY, y);
                }
            }
        }

        if (hasContent && maxX >= 0 && maxY >= 0) {
            const contentWidth = maxX - minX + 1;
            const contentHeight = maxY - minY + 1;

            // Calculate scaling to fit actual content into thumbnail
            const scale = Math.min(thumbnailSize / contentWidth, thumbnailSize / contentHeight);
            const scaledWidth = contentWidth * scale;
            const scaledHeight = contentHeight * scale;

            // Center the content in the thumbnail
            const offsetX = (thumbnailSize - scaledWidth) / 2;
            const offsetY = (thumbnailSize - scaledHeight) / 2;

            // Draw only the content region
            thumbCtx.drawImage(
                layer.canvas,
                minX, minY, contentWidth, contentHeight,
                offsetX, offsetY, scaledWidth, scaledHeight
            );
        }

        return thumbnailCanvas.toDataURL();
    }

    drawTransparencyGrid(ctx, width, height) {
        // Use different grid size for main canvas vs thumbnails
        const gridSize = width < 100 ? 4 : 16;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);

        ctx.fillStyle = '#e0e0e0';
        for (let x = 0; x < width; x += gridSize) {
            for (let y = 0; y < height; y += gridSize) {
                if ((Math.floor(x / gridSize) + Math.floor(y / gridSize)) % 2 === 0) {
                    ctx.fillRect(x, y, gridSize, gridSize);
                }
            }
        }
    }

    updateLayersList() {
        const list = document.getElementById('layersList');
        list.innerHTML = '';

        this.layers.slice().reverse().forEach((layer, reverseIndex) => {
            const index = this.layers.length - 1 - reverseIndex;
            const item = document.createElement('div');
            item.className = 'layer-item';
            if (index === this.currentLayerIndex) {
                item.classList.add('active');
            }

            // Generate thumbnail for this layer
            const thumbnailDataURL = this.generateLayerThumbnail(layer);

            item.innerHTML = `
                <div class="layer-visibility ${layer.visible ? 'visible' : ''}" data-index="${index}"></div>
                <div class="layer-thumbnail" style="background-image: url('${thumbnailDataURL}')"></div>
                <div class="layer-name">${layer.name}</div>
            `;

            item.addEventListener('click', (e) => {
                if (e.target.classList.contains('layer-visibility')) {
                    this.toggleLayerVisibility(index);
                } else {
                    this.selectLayer(index);
                }
            });

            // Double click to rename layer
            const layerNameElement = item.querySelector('.layer-name');
            if (layerNameElement) {
                layerNameElement.addEventListener('dblclick', (e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    this.startLayerRename(index, layerNameElement);
                });

            } else {
                console.error('Layer name element not found for layer:', layer.name);
            }

            this.setupLayerDragAndDrop(item, index);

            list.appendChild(item);
        });
    }

    setupLayerDragAndDrop(item, index) {
        item.draggable = true;

        item.addEventListener('dragstart', (e) => {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', index);
            item.classList.add('dragging');
        });

        item.addEventListener('dragend', () => {
            item.classList.remove('dragging');
        });

        item.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
        });

        item.addEventListener('drop', (e) => {
            e.preventDefault();
            const fromIndex = parseInt(e.dataTransfer.getData('text/plain'));
            const toIndex = index;

            if (fromIndex !== toIndex) {
                this.reorderLayers(fromIndex, toIndex);
            }
        });
    }

    reorderLayers(fromIndex, toIndex) {
        const layer = this.layers.splice(fromIndex, 1)[0];
        this.layers.splice(toIndex, 0, layer);

        if (this.currentLayerIndex === fromIndex) {
            this.currentLayerIndex = toIndex;
        } else if (fromIndex < this.currentLayerIndex && toIndex >= this.currentLayerIndex) {
            this.currentLayerIndex--;
        } else if (fromIndex > this.currentLayerIndex && toIndex <= this.currentLayerIndex) {
            this.currentLayerIndex++;
        }

        this.updateLayersList();
        this.renderCanvas();
        this.saveHistory();
    }

    toggleLayerVisibility(index) {
        console.log('toggleLayerVisibility called for layer:', index, this.layers[index].name);
        console.log('Current selection state:', {
            hasToolsManager: !!this.toolsManager,
            hasSelection: !!(this.toolsManager && this.toolsManager.selectedContent),
            currentLayer: this.currentLayerIndex
        });

        this.layers[index].visible = !this.layers[index].visible;
        this.updateLayersList();
        this.renderCanvas();

        console.log('After toggle - selection state:', {
            hasSelection: !!(this.toolsManager && this.toolsManager.selectedContent)
        });
    }

    selectLayer(index) {
        this.currentLayerIndex = index;
        this.updateLayersList();

        const layer = this.layers[index];
        document.getElementById('layerOpacity').value = layer.opacity;
        document.getElementById('layerOpacityValue').textContent = layer.opacity + '%';
        document.getElementById('blendMode').value = layer.blendMode;
    }

    setCurrentLayerOpacity(opacity) {
        if (this.layers[this.currentLayerIndex]) {
            this.layers[this.currentLayerIndex].opacity = opacity;
            document.getElementById('layerOpacity').value = opacity;
            document.getElementById('layerOpacityValue').textContent = opacity + '%';
            this.renderCanvas();
        }
    }

    resetColors() {
        this.colors.foreground = '#000000';
        this.colors.background = '#ffffff';
        this.toolSettings.brush.color = '#000000';
        this.toolSettings.text.color = '#000000';

        document.getElementById('fgColor').style.background = this.colors.foreground;
        document.getElementById('bgColor').style.background = this.colors.background;
        document.getElementById('colorPicker').value = this.colors.foreground;
    }

    swapColors() {
        const tempColor = this.colors.foreground;
        this.colors.foreground = this.colors.background;
        this.colors.background = tempColor;

        // Update tool colors if foreground changed
        this.toolSettings.brush.color = this.colors.foreground;
        this.toolSettings.text.color = this.colors.foreground;

        // Update UI
        document.getElementById('fgColor').style.background = this.colors.foreground;
        document.getElementById('bgColor').style.background = this.colors.background;
        document.getElementById('colorPicker').value = this.colors.foreground;
    }

    initializeColors() {
        // Set initial colors in the UI
        document.getElementById('fgColor').style.background = this.colors.foreground;
        document.getElementById('bgColor').style.background = this.colors.background;
        document.getElementById('colorPicker').value = this.colors.foreground;
    }

    startLayerRename(layerIndex, nameElement) {
        const layer = this.layers[layerIndex];
        if (!layer) return;

        this.showRenameModal(layer.name, (newName) => {
            if (newName && newName.trim() !== '') {
                layer.name = newName.trim();
                this.updateLayersList();
                this.saveHistory();
            }
        });
    }

    showRenameModal(currentName, onConfirm) {
        // Create modal overlay
        const overlay = document.createElement('div');
        overlay.className = 'modal-overlay';
        overlay.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: rgba(0, 0, 0, 0.5);
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 10000;
        `;

        // Create modal dialog
        const modal = document.createElement('div');
        modal.className = 'rename-modal';
        modal.style.cssText = `
            background: linear-gradient(to bottom, #d0d0d0, #b8b8b8);
            border: 2px outset #c0c0c0;
            box-shadow: 4px 4px 8px rgba(0, 0, 0, 0.5);
            padding: 0;
            min-width: 300px;
            font-family: 'Segoe UI', sans-serif;
        `;

        // Create modal content
        modal.innerHTML = `
            <div style="
                background: linear-gradient(to bottom, #4a90d9, #3670b8);
                color: white;
                padding: 8px 12px;
                font-size: 13px;
                font-weight: bold;
                border-bottom: 1px solid #2050a0;
            ">Rename Layer</div>
            <div style="padding: 20px;">
                <div style="margin-bottom: 10px; color: #000; font-size: 12px;">Layer name:</div>
                <input type="text" id="renameInput" value="${currentName}" style="
                    width: 100%;
                    padding: 4px 6px;
                    border: 2px inset #c0c0c0;
                    font-size: 12px;
                    background: white;
                    color: black;
                    box-sizing: border-box;
                ">
                <div style="margin-top: 16px; text-align: right;">
                    <button id="renameCancel" style="
                        margin-right: 8px;
                        padding: 4px 16px;
                        border: 2px outset #c0c0c0;
                        background: linear-gradient(to bottom, #e0e0e0, #c0c0c0);
                        color: black;
                        font-size: 11px;
                        cursor: pointer;
                    ">Cancel</button>
                    <button id="renameOK" style="
                        padding: 4px 16px;
                        border: 2px outset #c0c0c0;
                        background: linear-gradient(to bottom, #e0e0e0, #c0c0c0);
                        color: black;
                        font-size: 11px;
                        cursor: pointer;
                        font-weight: bold;
                    ">OK</button>
                </div>
            </div>
        `;

        overlay.appendChild(modal);
        document.body.appendChild(overlay);

        // Get elements
        const input = modal.querySelector('#renameInput');
        const okBtn = modal.querySelector('#renameOK');
        const cancelBtn = modal.querySelector('#renameCancel');

        // Focus and select text
        setTimeout(() => {
            input.focus();
            input.select();
        }, 10);

        // Close modal function
        const closeModal = (confirm = false) => {
            if (confirm) {
                onConfirm(input.value);
            }
            overlay.remove();
        };

        // Event handlers
        okBtn.addEventListener('click', () => closeModal(true));
        cancelBtn.addEventListener('click', () => closeModal(false));

        // Button hover effects
        [okBtn, cancelBtn].forEach(btn => {
            btn.addEventListener('mouseenter', () => {
                btn.style.background = 'linear-gradient(to bottom, #f0f0f0, #d0d0d0)';
            });
            btn.addEventListener('mouseleave', () => {
                btn.style.background = 'linear-gradient(to bottom, #e0e0e0, #c0c0c0)';
            });
        });

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                closeModal(true);
            } else if (e.key === 'Escape') {
                closeModal(false);
            }
        });

        // Close on overlay click
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) {
                closeModal(false);
            }
        });
    }

    saveHistory() {
        if (this.historyStep < this.history.length - 1) {
            this.history = this.history.slice(0, this.historyStep + 1);
        }

        const state = {
            layers: this.layers.map(layer => ({
                ...layer,
                canvas: this.cloneCanvas(layer.canvas)
            })),
            currentLayerIndex: this.currentLayerIndex,
            canvasWidth: this.canvas.width,
            canvasHeight: this.canvas.height
        };

        this.history.push(state);

        if (this.history.length > this.maxHistory) {
            this.history.shift();
        } else {
            this.historyStep++;
        }

        this.updateHistoryList();
    }

    cloneCanvas(originalCanvas) {
        const newCanvas = document.createElement('canvas');
        newCanvas.width = originalCanvas.width;
        newCanvas.height = originalCanvas.height;
        const ctx = newCanvas.getContext('2d');
        ctx.drawImage(originalCanvas, 0, 0);
        return newCanvas;
    }

    undo() {
        if (this.historyStep > 0) {
            this.historyStep--;
            this.restoreState(this.history[this.historyStep]);
        }
    }

    redo() {
        if (this.historyStep < this.history.length - 1) {
            this.historyStep++;
            this.restoreState(this.history[this.historyStep]);
        }
    }

    restoreState(state) {
        this.layers = state.layers.map(layer => ({
            ...layer,
            canvas: this.cloneCanvas(layer.canvas)
        }));
        this.currentLayerIndex = state.currentLayerIndex;

        // Restore canvas dimensions if they were saved (for backwards compatibility)
        if (state.canvasWidth && state.canvasHeight) {
            this.canvas.width = state.canvasWidth;
            this.canvas.height = state.canvasHeight;

            // Update UI to show the restored canvas size
            document.getElementById('canvasWidth').textContent = state.canvasWidth;
            document.getElementById('canvasHeight').textContent = state.canvasHeight;
        } else {
            // For old states without canvas dimensions, keep current canvas size
            // This maintains backwards compatibility
        }

        this.updateLayersList();
        this.renderCanvas();
        this.updateHistoryList();
    }

    updateHistoryList() {
        const list = document.getElementById('historyList');
        list.innerHTML = '';

        this.history.forEach((state, index) => {
            const item = document.createElement('div');
            item.className = 'history-item';
            if (index === this.historyStep) {
                item.classList.add('active');
            }
            item.textContent = `State ${index + 1}`;
            item.addEventListener('click', () => {
                this.historyStep = index;
                this.restoreState(state);
            });
            list.appendChild(item);
        });
    }

    saveImage() {
        const link = document.createElement('a');
        link.download = 'photoshop-image.png';
        link.href = this.canvas.toDataURL();
        link.click();
    }

    setupAutosave() {
        // Save to localStorage every 5 seconds if there are changes
        setInterval(() => {
            if (this.hasChanges) {
                this.saveToLocalStorage();
                this.hasChanges = false;
            }
        }, 5000);

        // Save before page unload
        window.addEventListener('beforeunload', () => {
            if (this.hasChanges) {
                this.saveToLocalStorage();
            }
        });
    }

    saveToLocalStorage() {
        try {
            const state = {
                version: '1.0',
                timestamp: Date.now(),
                canvas: {
                    width: this.canvas.width,
                    height: this.canvas.height
                },
                layers: this.layers.map(layer => ({
                    id: layer.id,
                    name: layer.name,
                    visible: layer.visible,
                    opacity: layer.opacity,
                    blendMode: layer.blendMode,
                    locked: layer.locked,
                    x: layer.x,
                    y: layer.y,
                    width: layer.width,
                    height: layer.height,
                    rotation: layer.rotation,
                    scale: { ...layer.scale },
                    imageData: layer.canvas.toDataURL('image/png')
                })),
                currentLayerIndex: this.currentLayerIndex,
                currentTool: this.currentTool,
                toolSettings: JSON.parse(JSON.stringify(this.toolSettings)),
                zoom: this.zoom
            };

            // Compress the data
            const stateString = JSON.stringify(state);

            // Check if data is too large (localStorage has ~5-10MB limit)
            if (stateString.length > 4 * 1024 * 1024) {
                console.warn('Project too large for localStorage, saving compressed version');
                // Save a lighter version with lower quality images
                state.layers = state.layers.map(layer => ({
                    ...layer,
                    imageData: this.compressImageData(layer.imageData)
                }));
            }

            localStorage.setItem('photoshock_project', JSON.stringify(state));
            localStorage.setItem('photoshock_lastSave', Date.now().toString());

            // Show save indicator
            this.showSaveIndicator();

        } catch (e) {
            console.error('Failed to save to localStorage:', e);
            if (e.name === 'QuotaExceededError') {
                alert('Storage quota exceeded. Please save your work as an image file.');
            }
        }
    }

    restoreFromLocalStorage() {
        try {
            const savedState = localStorage.getItem('photoshock_project');
            if (!savedState) return false;

            const state = JSON.parse(savedState);

            // Check version compatibility
            if (state.version !== '1.0') {
                console.warn('Incompatible save version');
                return false;
            }

            // Restore canvas size
            this.canvas.width = state.canvas.width;
            this.canvas.height = state.canvas.height;
            document.getElementById('canvasWidth').textContent = state.canvas.width;
            document.getElementById('canvasHeight').textContent = state.canvas.height;

            // Restore layers
            this.layers = [];
            const loadPromises = state.layers.map((layerData, index) => {
                return new Promise((resolve) => {
                    const layer = {
                        id: layerData.id,
                        name: layerData.name,
                        canvas: document.createElement('canvas'),
                        visible: layerData.visible,
                        opacity: layerData.opacity,
                        blendMode: layerData.blendMode,
                        locked: layerData.locked || false,
                        x: layerData.x,
                        y: layerData.y,
                        width: layerData.width,
                        height: layerData.height,
                        rotation: layerData.rotation || 0,
                        scale: layerData.scale || { x: 1, y: 1 }
                    };

                    // Load image data
                    const img = new Image();
                    img.onload = () => {
                        layer.canvas.width = img.width;
                        layer.canvas.height = img.height;
                        const ctx = layer.canvas.getContext('2d');
                        ctx.drawImage(img, 0, 0);
                        this.layers[index] = layer;
                        resolve();
                    };
                    img.onerror = () => {
                        // If image fails to load, create empty layer
                        layer.canvas.width = layerData.width;
                        layer.canvas.height = layerData.height;
                        this.layers[index] = layer;
                        resolve();
                    };
                    img.src = layerData.imageData;
                });
            });

            // Wait for all layers to load
            Promise.all(loadPromises).then(() => {
                // Restore other settings
                this.currentLayerIndex = state.currentLayerIndex || 0;
                this.currentTool = state.currentTool || 'brush';
                this.toolSettings = state.toolSettings || this.toolSettings;
                this.zoom = state.zoom || 1;

                // Update UI
                this.renderCanvas();
                this.updateLayersList();
                this.selectTool(this.currentTool);

                // Update tool settings UI
                if (this.toolSettings.brush) {
                    document.getElementById('brushSize').value = this.toolSettings.brush.size;
                    document.getElementById('brushSizeValue').textContent = this.toolSettings.brush.size;
                    document.getElementById('brushOpacity').value = this.toolSettings.brush.opacity;
                    document.getElementById('brushOpacityValue').textContent = this.toolSettings.brush.opacity;
                    document.getElementById('colorPicker').value = this.toolSettings.brush.color;
                    document.getElementById('fgColor').style.background = this.toolSettings.brush.color;
                }

                // Update zoom
                this.setZoom(this.zoom);

                // Show restore message
                const lastSave = localStorage.getItem('photoshock_lastSave');
                if (lastSave) {
                    const date = new Date(parseInt(lastSave));
                    const timeAgo = this.getTimeAgo(date);
                    this.showStatus(`Restored project from ${timeAgo}`);
                }
            });

            return true;

        } catch (e) {
            console.error('Failed to restore from localStorage:', e);
            return false;
        }
    }

    compressImageData(dataUrl) {
        // Create a temporary canvas to compress the image
        const img = new Image();
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        img.src = dataUrl;
        canvas.width = img.width;
        canvas.height = img.height;
        ctx.drawImage(img, 0, 0);

        // Return compressed JPEG instead of PNG
        return canvas.toDataURL('image/jpeg', 0.7);
    }

    clearLocalStorage() {
        if (confirm('This will clear all saved data. Are you sure?')) {
            localStorage.removeItem('photoshock_project');
            localStorage.removeItem('photoshock_lastSave');
            location.reload();
        }
    }

    showSaveIndicator() {
        const indicator = document.createElement('div');
        indicator.style.cssText = `
            position: fixed;
            top: 30px;
            right: 20px;
            background: #4a90d9;
            color: white;
            padding: 8px 16px;
            border-radius: 4px;
            font-size: 12px;
            z-index: 10000;
            animation: fadeInOut 2s;
        `;
        indicator.textContent = '✓ Auto-saved';

        const style = document.createElement('style');
        style.textContent = `
            @keyframes fadeInOut {
                0% { opacity: 0; transform: translateY(-10px); }
                20% { opacity: 1; transform: translateY(0); }
                80% { opacity: 1; transform: translateY(0); }
                100% { opacity: 0; transform: translateY(-10px); }
            }
        `;
        document.head.appendChild(style);

        document.body.appendChild(indicator);
        setTimeout(() => indicator.remove(), 2000);
    }

    showStatus(message) {
        document.getElementById('statusMessage').textContent = message;
        setTimeout(() => {
            document.getElementById('statusMessage').textContent = 'Ready';
        }, 3000);
    }

    getTimeAgo(date) {
        const seconds = Math.floor((new Date() - date) / 1000);

        if (seconds < 60) return 'just now';
        if (seconds < 3600) return Math.floor(seconds / 60) + ' minutes ago';
        if (seconds < 86400) return Math.floor(seconds / 3600) + ' hours ago';
        return Math.floor(seconds / 86400) + ' days ago';
    }

    showFileMenu(e) {
        const fileMenu = document.createElement('div');
        fileMenu.className = 'context-menu';
        fileMenu.style.left = e.target.offsetLeft + 'px';
        fileMenu.style.top = (e.target.offsetTop + e.target.offsetHeight) + 'px';

        const lastSave = localStorage.getItem('photoshock_lastSave');
        const hasSavedData = localStorage.getItem('photoshock_project');

        fileMenu.innerHTML = `
            <div class="menu-option" data-action="new">New Project</div>
            <div class="menu-option" data-action="open">Open Image...</div>
            <div class="menu-separator"></div>
            <div class="menu-option" data-action="save">Save Image...</div>
            <div class="menu-option" data-action="save-project">Save Project to localStorage</div>
            <div class="menu-separator"></div>
            ${hasSavedData ? `
                <div class="menu-option" data-action="restore">Restore Project ${lastSave ? '(' + this.getTimeAgo(new Date(parseInt(lastSave))) + ')' : ''}</div>
                <div class="menu-option" data-action="clear-storage">Clear Saved Data</div>
                <div class="menu-separator"></div>
            ` : ''}
            <div class="menu-option" data-action="export-layers">Export All Layers</div>
            <div class="menu-option" data-action="import-psd">Import PSD (Limited)</div>
        `;

        document.body.appendChild(fileMenu);

        fileMenu.querySelectorAll('.menu-option').forEach(option => {
            option.addEventListener('click', () => {
                this.handleFileMenuAction(option.dataset.action);
                fileMenu.remove();
            });
        });

        setTimeout(() => {
            document.addEventListener('click', () => fileMenu.remove(), { once: true });
        }, 10);
    }

    handleFileMenuAction(action) {
        switch (action) {
            case 'new':
                this.newProject();
                break;
            case 'open':
                document.getElementById('fileInput').click();
                break;
            case 'save':
                this.saveImage();
                break;
            case 'save-project':
                this.saveToLocalStorage();
                this.showStatus('Project saved to localStorage');
                break;
            case 'restore':
                if (this.restoreFromLocalStorage()) {
                    this.showStatus('Project restored successfully');
                } else {
                    this.showStatus('Failed to restore project');
                }
                break;
            case 'clear-storage':
                this.clearLocalStorage();
                break;
            case 'export-layers':
                this.exportAllLayers();
                break;
            case 'import-psd':
                this.showStatus('PSD import not yet implemented');
                break;
        }
    }

    showImageMenu(e) {
        // Remove any existing menus first
        document.querySelectorAll('.context-menu').forEach(menu => menu.remove());

        const imageMenu = document.createElement('div');
        imageMenu.className = 'context-menu';
        imageMenu.style.position = 'absolute';
        imageMenu.style.left = e.target.offsetLeft + 'px';
        imageMenu.style.top = (e.target.offsetTop + e.target.offsetHeight) + 'px';
        imageMenu.style.zIndex = '10001';

        imageMenu.innerHTML = `
            <div class="menu-option" data-action="resize-export">Image Size & Export...</div>
            <div class="menu-separator"></div>
            <div class="menu-option" data-action="canvas-size">Canvas Size...</div>
            <div class="menu-separator"></div>
            <div class="menu-option" data-action="auto-crop">Auto Crop</div>
            <div class="menu-option" data-action="trim">Trim...</div>
        `;

        document.body.appendChild(imageMenu);

        imageMenu.querySelectorAll('.menu-option').forEach(option => {
            option.addEventListener('click', () => {
                this.handleImageMenuAction(option.dataset.action);
                imageMenu.remove();
            });
        });

        setTimeout(() => {
            document.addEventListener('click', () => imageMenu.remove(), { once: true });
        }, 10);
    }

    handleImageMenuAction(action) {
        switch (action) {
            case 'resize-export':
                if (this.resizeExportManager) {
                    this.resizeExportManager.open();
                } else {
                    this.showStatus('Resize & Export panel not available');
                }
                break;
            case 'canvas-size':
                this.showCanvasSizeDialog();
                break;
            case 'auto-crop':
                this.autoCrop();
                break;
            case 'trim':
                this.showStatus('Trim feature not yet implemented');
                break;
        }
    }

    newProject() {
        if (confirm('Create new project? Current work will be saved to localStorage.')) {
            this.saveToLocalStorage();

            // Reset everything
            this.layers = [];
            this.currentLayerIndex = 0;
            this.history = [];
            this.historyStep = -1;
            this.zoom = 1;

            // Create new canvas - default 800x800
            this.canvas.width = 800;
            this.canvas.height = 800;

            this.createInitialLayer();
            this.updateLayersList();
            this.renderCanvas();

            document.getElementById('canvasWidth').textContent = 800;
            document.getElementById('canvasHeight').textContent = 800;
            this.setZoom(1);

            this.showStatus('New project created (800x800)');
        }
    }

    exportAllLayers() {
        this.layers.forEach((layer, index) => {
            const link = document.createElement('a');
            link.download = `${layer.name || 'Layer ' + (index + 1)}.png`;
            link.href = layer.canvas.toDataURL();
            link.click();
        });

        this.showStatus(`Exported ${this.layers.length} layers`);
    }

    showLayerMenu(e) {
        const layerMenu = document.createElement('div');
        layerMenu.className = 'context-menu';
        layerMenu.style.left = e.target.offsetLeft + 'px';
        layerMenu.style.top = (e.target.offsetTop + e.target.offsetHeight) + 'px';

        layerMenu.innerHTML = `
            <div class="menu-option" data-action="new-layer">New Layer...</div>
            <div class="menu-option" data-action="duplicate-layer">Duplicate Layer</div>
            <div class="menu-option" data-action="delete-layer">Delete Layer</div>
            <div class="menu-separator"></div>
            <div class="menu-option submenu" data-action="transform">Transform ▶
                <div class="submenu-content">
                    <div class="menu-option" data-action="scale">Scale</div>
                    <div class="menu-option" data-action="rotate">Rotate</div>
                    <div class="menu-option" data-action="skew">Skew</div>
                    <div class="menu-option" data-action="distort">Distort</div>
                    <div class="menu-separator"></div>
                    <div class="menu-option" data-action="flip-horizontal">Flip Horizontal</div>
                    <div class="menu-option" data-action="flip-vertical">Flip Vertical</div>
                    <div class="menu-option" data-action="rotate-90-cw">Rotate 90° CW</div>
                    <div class="menu-option" data-action="rotate-90-ccw">Rotate 90° CCW</div>
                </div>
            </div>
            <div class="menu-separator"></div>
            <div class="menu-option" data-action="flatten-image">Flatten Image</div>
        `;

        this.hideAllMenus();
        document.body.appendChild(layerMenu);

        // Handle submenu interactions
        const transformSubmenu = layerMenu.querySelector('[data-action="transform"]');
        if (transformSubmenu) {
            transformSubmenu.addEventListener('mouseenter', () => {
                transformSubmenu.querySelector('.submenu-content').style.display = 'block';
            });
            transformSubmenu.addEventListener('mouseleave', () => {
                transformSubmenu.querySelector('.submenu-content').style.display = 'none';
            });
        }

        layerMenu.addEventListener('click', (e) => {
            e.stopPropagation();
            const action = e.target.dataset.action;
            if (action && !e.target.classList.contains('submenu')) {
                this.handleLayerMenuAction(action);
                this.hideAllMenus();
            }
        });

        // Close menu when clicking outside
        setTimeout(() => {
            document.addEventListener('click', (e) => {
                if (!e.target.closest('.context-menu') && !e.target.classList.contains('menu-item')) {
                    this.hideAllMenus();
                }
            });
        }, 100);
    }

    hideAllMenus() {
        // Remove all dynamically created context menus
        const existingMenus = document.querySelectorAll('.context-menu:not(#contextMenu)');
        existingMenus.forEach(menu => menu.remove());

        // Hide static context menu
        const contextMenu = document.getElementById('contextMenu');
        if (contextMenu) {
            contextMenu.classList.add('hidden');
        }
    }

    handleLayerMenuAction(action) {
        switch (action) {
            case 'new-layer':
                this.createNewLayer();
                break;
            case 'duplicate-layer':
                if (this.layerManager) {
                    this.layerManager.duplicateLayer(this.currentLayerIndex);
                }
                break;
            case 'delete-layer':
                this.deleteCurrentLayer();
                break;
            case 'scale':
                this.startTransformMode('scale');
                break;
            case 'rotate':
                this.startTransformMode('rotate');
                break;
            case 'skew':
                this.startTransformMode('skew');
                break;
            case 'distort':
                this.startTransformMode('distort');
                break;
            case 'flip-horizontal':
                if (this.transformManager) {
                    this.transformManager.flipHorizontal();
                }
                break;
            case 'flip-vertical':
                if (this.transformManager) {
                    this.transformManager.flipVertical();
                }
                break;
            case 'rotate-90-cw':
                if (this.transformManager) {
                    this.transformManager.rotate90CW();
                }
                break;
            case 'rotate-90-ccw':
                if (this.transformManager) {
                    this.transformManager.rotate90CCW();
                }
                break;
            case 'flatten-image':
                this.flattenImage();
                break;
        }
    }

    startTransformMode(mode) {
        const layer = this.layers[this.currentLayerIndex];
        if (!layer || layer.locked) {
            this.showStatus('Please select an unlocked layer');
            return;
        }

        this.transformMode = mode;
        this.showTransformHandles(mode);
        this.showStatus(`Transform ${mode} mode - Enter to apply, Escape to cancel`);
    }

    showTransformHandles(mode) {
        const handles = document.getElementById('transformHandles');
        if (!handles) return;

        handles.classList.remove('hidden');

        // Show different handles based on mode
        const cornerHandles = handles.querySelectorAll('[data-handle="tl"], [data-handle="tr"], [data-handle="bl"], [data-handle="br"]');
        const sideHandles = handles.querySelectorAll('[data-handle="t"], [data-handle="r"], [data-handle="b"], [data-handle="l"]');
        const rotateHandle = handles.querySelector('[data-handle="rotate"]');

        // Reset visibility
        cornerHandles.forEach(h => h.style.display = 'block');
        sideHandles.forEach(h => h.style.display = 'block');
        if (rotateHandle) rotateHandle.style.display = 'none';

        switch (mode) {
            case 'scale':
                // Only corner handles for proportional scaling
                sideHandles.forEach(h => h.style.display = 'none');
                break;
            case 'rotate':
                // Hide all resize handles, show rotate handle
                cornerHandles.forEach(h => h.style.display = 'none');
                sideHandles.forEach(h => h.style.display = 'none');
                if (rotateHandle) rotateHandle.style.display = 'block';
                break;
            case 'skew':
            case 'distort':
                // Show all handles
                break;
        }

        this.updateTransformHandles();
    }

    showCanvasSizeDialog() {
        const currentWidth = this.canvas.width;
        const currentHeight = this.canvas.height;

        this.showResizeModal('Canvas Size', currentWidth, currentHeight, (width, height, anchor) => {
            this.resizeCanvas(width, height, anchor);
        });
    }

    showImageSizeDialog() {
        const currentWidth = this.canvas.width;
        const currentHeight = this.canvas.height;

        this.showResizeModal('Image Size', currentWidth, currentHeight, (width, height) => {
            this.resizeImage(width, height);
        });
    }

    showResizeModal(title, currentWidth, currentHeight, onConfirm) {
        // Create modal overlay
        const overlay = document.createElement('div');
        overlay.className = 'modal-overlay';
        overlay.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: rgba(0, 0, 0, 0.5);
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 10000;
        `;

        // Create modal dialog
        const modal = document.createElement('div');
        modal.className = 'resize-modal';
        modal.style.cssText = `
            background: linear-gradient(to bottom, #d0d0d0, #b8b8b8);
            border: 2px outset #c0c0c0;
            box-shadow: 4px 4px 8px rgba(0, 0, 0, 0.5);
            padding: 0;
            min-width: 350px;
            font-family: 'Segoe UI', sans-serif;
        `;

        const isCanvasSize = title === 'Canvas Size';

        // Create modal content
        modal.innerHTML = `
            <div style="
                background: linear-gradient(to bottom, #4a90d9, #3670b8);
                color: white;
                padding: 8px 12px;
                font-size: 13px;
                font-weight: bold;
                border-bottom: 1px solid #2050a0;
            ">${title}</div>
            <div style="padding: 20px;">
                <div style="display: flex; align-items: center; margin-bottom: 12px;">
                    <div style="width: 60px; color: #000; font-size: 12px;">Width:</div>
                    <input type="number" id="widthInput" value="${currentWidth}" min="1" max="5000" style="
                        width: 80px;
                        padding: 4px 6px;
                        border: 2px inset #c0c0c0;
                        font-size: 12px;
                        background: white;
                        color: black;
                        margin-right: 8px;
                    ">
                    <span style="color: #000; font-size: 12px;">pixels</span>
                </div>
                <div style="display: flex; align-items: center; margin-bottom: 16px;">
                    <div style="width: 60px; color: #000; font-size: 12px;">Height:</div>
                    <input type="number" id="heightInput" value="${currentHeight}" min="1" max="5000" style="
                        width: 80px;
                        padding: 4px 6px;
                        border: 2px inset #c0c0c0;
                        font-size: 12px;
                        background: white;
                        color: black;
                        margin-right: 8px;
                    ">
                    <span style="color: #000; font-size: 12px;">pixels</span>
                </div>
                ${isCanvasSize ? `
                    <div style="margin-bottom: 16px;">
                        <div style="color: #000; font-size: 12px; margin-bottom: 8px;">Anchor:</div>
                        <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 2px; width: 90px;">
                            <button type="button" class="anchor-btn" data-anchor="top-left" style="width: 28px; height: 28px; border: 1px outset #c0c0c0; background: #e0e0e0; cursor: pointer;">↖</button>
                            <button type="button" class="anchor-btn" data-anchor="top" style="width: 28px; height: 28px; border: 1px outset #c0c0c0; background: #e0e0e0; cursor: pointer;">↑</button>
                            <button type="button" class="anchor-btn" data-anchor="top-right" style="width: 28px; height: 28px; border: 1px outset #c0c0c0; background: #e0e0e0; cursor: pointer;">↗</button>
                            <button type="button" class="anchor-btn" data-anchor="left" style="width: 28px; height: 28px; border: 1px outset #c0c0c0; background: #e0e0e0; cursor: pointer;">←</button>
                            <button type="button" class="anchor-btn active" data-anchor="center" style="width: 28px; height: 28px; border: 1px inset #c0c0c0; background: #b0b0b0; cursor: pointer;">●</button>
                            <button type="button" class="anchor-btn" data-anchor="right" style="width: 28px; height: 28px; border: 1px outset #c0c0c0; background: #e0e0e0; cursor: pointer;">→</button>
                            <button type="button" class="anchor-btn" data-anchor="bottom-left" style="width: 28px; height: 28px; border: 1px outset #c0c0c0; background: #e0e0e0; cursor: pointer;">↙</button>
                            <button type="button" class="anchor-btn" data-anchor="bottom" style="width: 28px; height: 28px; border: 1px outset #c0c0c0; background: #e0e0e0; cursor: pointer;">↓</button>
                            <button type="button" class="anchor-btn" data-anchor="bottom-right" style="width: 28px; height: 28px; border: 1px outset #c0c0c0; background: #e0e0e0; cursor: pointer;">↘</button>
                        </div>
                    </div>
                ` : ''}
                <div style="margin-top: 16px; text-align: right;">
                    <button id="resizeCancel" style="
                        margin-right: 8px;
                        padding: 4px 16px;
                        border: 2px outset #c0c0c0;
                        background: linear-gradient(to bottom, #e0e0e0, #c0c0c0);
                        color: black;
                        font-size: 11px;
                        cursor: pointer;
                    ">Cancel</button>
                    <button id="resizeOK" style="
                        padding: 4px 16px;
                        border: 2px outset #c0c0c0;
                        background: linear-gradient(to bottom, #e0e0e0, #c0c0c0);
                        color: black;
                        font-size: 11px;
                        cursor: pointer;
                        font-weight: bold;
                    ">OK</button>
                </div>
            </div>
        `;

        overlay.appendChild(modal);
        document.body.appendChild(overlay);

        // Get elements
        const widthInput = modal.querySelector('#widthInput');
        const heightInput = modal.querySelector('#heightInput');
        const okBtn = modal.querySelector('#resizeOK');
        const cancelBtn = modal.querySelector('#resizeCancel');
        let selectedAnchor = 'center';

        // Anchor selection for canvas size
        if (isCanvasSize) {
            const anchorBtns = modal.querySelectorAll('.anchor-btn');
            anchorBtns.forEach(btn => {
                btn.addEventListener('click', () => {
                    anchorBtns.forEach(b => {
                        b.style.border = '1px outset #c0c0c0';
                        b.style.background = '#e0e0e0';
                        b.classList.remove('active');
                    });
                    btn.style.border = '1px inset #c0c0c0';
                    btn.style.background = '#b0b0b0';
                    btn.classList.add('active');
                    selectedAnchor = btn.dataset.anchor;
                });
            });
        }

        // Focus width input
        setTimeout(() => {
            widthInput.focus();
            widthInput.select();
        }, 10);

        // Close modal function
        const closeModal = (confirm = false) => {
            if (confirm) {
                const width = parseInt(widthInput.value);
                const height = parseInt(heightInput.value);
                if (width > 0 && height > 0) {
                    onConfirm(width, height, selectedAnchor);
                }
            }
            overlay.remove();
        };

        // Event handlers
        okBtn.addEventListener('click', () => closeModal(true));
        cancelBtn.addEventListener('click', () => closeModal(false));

        // Button hover effects
        [okBtn, cancelBtn].forEach(btn => {
            btn.addEventListener('mouseenter', () => {
                btn.style.background = 'linear-gradient(to bottom, #f0f0f0, #d0d0d0)';
            });
            btn.addEventListener('mouseleave', () => {
                btn.style.background = 'linear-gradient(to bottom, #e0e0e0, #c0c0c0)';
            });
        });

        [widthInput, heightInput].forEach(input => {
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    closeModal(true);
                } else if (e.key === 'Escape') {
                    closeModal(false);
                }
            });
        });

        // Close on overlay click
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) {
                closeModal(false);
            }
        });
    }

    resizeCanvas(newWidth, newHeight, anchor = 'center') {
        const oldWidth = this.canvas.width;
        const oldHeight = this.canvas.height;

        // Calculate offset based on anchor
        let offsetX = 0;
        let offsetY = 0;

        switch (anchor) {
            case 'top-left':
                offsetX = 0;
                offsetY = 0;
                break;
            case 'top':
                offsetX = (newWidth - oldWidth) / 2;
                offsetY = 0;
                break;
            case 'top-right':
                offsetX = newWidth - oldWidth;
                offsetY = 0;
                break;
            case 'left':
                offsetX = 0;
                offsetY = (newHeight - oldHeight) / 2;
                break;
            case 'center':
                offsetX = (newWidth - oldWidth) / 2;
                offsetY = (newHeight - oldHeight) / 2;
                break;
            case 'right':
                offsetX = newWidth - oldWidth;
                offsetY = (newHeight - oldHeight) / 2;
                break;
            case 'bottom-left':
                offsetX = 0;
                offsetY = newHeight - oldHeight;
                break;
            case 'bottom':
                offsetX = (newWidth - oldWidth) / 2;
                offsetY = newHeight - oldHeight;
                break;
            case 'bottom-right':
                offsetX = newWidth - oldWidth;
                offsetY = newHeight - oldHeight;
                break;
        }

        // Resize canvas
        this.canvas.width = newWidth;
        this.canvas.height = newHeight;

        // Adjust all layers
        this.layers.forEach(layer => {
            layer.x += offsetX;
            layer.y += offsetY;
        });

        this.saveHistory();
        this.renderCanvas();

        document.getElementById('canvasWidth').textContent = newWidth;
        document.getElementById('canvasHeight').textContent = newHeight;

        this.showStatus(`Canvas resized to ${newWidth}x${newHeight}`);
    }

    resizeImage(newWidth, newHeight) {
        const oldWidth = this.canvas.width;
        const oldHeight = this.canvas.height;

        const scaleX = newWidth / oldWidth;
        const scaleY = newHeight / oldHeight;

        // Resize canvas
        this.canvas.width = newWidth;
        this.canvas.height = newHeight;

        // Scale all layers
        this.layers.forEach(layer => {
            // Create new scaled canvas for the layer
            const scaledCanvas = document.createElement('canvas');
            scaledCanvas.width = layer.canvas.width * scaleX;
            scaledCanvas.height = layer.canvas.height * scaleY;
            const ctx = scaledCanvas.getContext('2d');

            ctx.drawImage(layer.canvas, 0, 0, scaledCanvas.width, scaledCanvas.height);

            layer.canvas = scaledCanvas;
            layer.x *= scaleX;
            layer.y *= scaleY;
            layer.width = scaledCanvas.width;
            layer.height = scaledCanvas.height;
        });

        this.saveHistory();
        this.renderCanvas();

        document.getElementById('canvasWidth').textContent = newWidth;
        document.getElementById('canvasHeight').textContent = newHeight;

        this.showStatus(`Image resized to ${newWidth}x${newHeight}`);
    }

    startTransform() {
        const layer = this.layers[this.currentLayerIndex];
        if (!layer) return;

        this.transform = {
            layer: layer,
            startX: layer.x,
            startY: layer.y,
            startWidth: layer.width,
            startHeight: layer.height,
            startRotation: layer.rotation,
            startScaleX: layer.scale.x,
            startScaleY: layer.scale.y
        };

        const handles = document.getElementById('transformHandles');
        handles.classList.remove('hidden');
        this.updateTransformHandles();
    }

    cancelTransform() {
        if (this.transform) {
            const layer = this.transform.layer;
            layer.x = this.transform.startX;
            layer.y = this.transform.startY;
            layer.width = this.transform.startWidth;
            layer.height = this.transform.startHeight;
            layer.rotation = this.transform.startRotation;
            layer.scale.x = this.transform.startScaleX;
            layer.scale.y = this.transform.startScaleY;

            this.transform = null;
            document.getElementById('transformHandles').classList.add('hidden');
            this.renderCanvas();
        }
    }

    updateTransformHandles() {
        if (!this.transform) return;

        const layer = this.transform.layer;
        const handles = document.getElementById('transformHandles');
        const canvasRect = this.canvas.getBoundingClientRect();
        const containerRect = document.getElementById('canvasWrapper').getBoundingClientRect();

        const actualWidth = layer.width * layer.scale.x;
        const actualHeight = layer.height * layer.scale.y;

        // Position handles relative to the canvas, not the container
        const left = layer.x;
        const top = layer.y;

        handles.style.left = left + 'px';
        handles.style.top = top + 'px';
        handles.style.width = actualWidth + 'px';
        handles.style.height = actualHeight + 'px';
        handles.style.transform = `rotate(${layer.rotation}deg)`;
        handles.style.transformOrigin = 'center center';

        // Make sure handles are visible even when layer extends beyond canvas
        handles.style.zIndex = '1000';
        handles.style.overflow = 'visible';

        // Update info panel with layer dimensions (not canvas dimensions)
        const infoWidth = document.getElementById('canvasWidth').parentNode.firstChild;
        const infoHeight = document.getElementById('canvasHeight').parentNode.firstChild;
        if (this.transform) {
            // Show layer size when transforming
            infoWidth.textContent = 'Layer W: ';
            infoHeight.textContent = 'Layer H: ';
            document.getElementById('canvasWidth').textContent = Math.round(actualWidth);
            document.getElementById('canvasHeight').textContent = Math.round(actualHeight);
        } else {
            // Show canvas size normally
            infoWidth.textContent = 'W: ';
            infoHeight.textContent = 'H: ';
            document.getElementById('canvasWidth').textContent = this.canvas.width;
            document.getElementById('canvasHeight').textContent = this.canvas.height;
        }
    }

    setupTransformHandles() {
        // Add event listeners to transform handles
        document.addEventListener('mousedown', (e) => {
            if (e.target.classList.contains('handle') || e.target.classList.contains('rotate-handle')) {
                e.stopPropagation();
                this.startHandleTransform(e, e.target.dataset.handle);
            }
        });

        document.addEventListener('mousemove', (e) => {
            if (this.isTransformingHandle) {
                this.updateHandleTransform(e);
            }
        });

        document.addEventListener('mouseup', () => {
            if (this.isTransformingHandle) {
                this.endHandleTransform();
            }
        });
    }

    startHandleTransform(e, handleType) {
        if (!this.transform) return;

        const layer = this.layers[this.currentLayerIndex];
        if (!layer || layer.locked) return;

        this.isTransformingHandle = true;
        this.currentHandle = handleType;

        const rect = this.canvas.getBoundingClientRect();
        this.transformStart = {
            mouseX: e.clientX,
            mouseY: e.clientY,
            layerX: layer.x,
            layerY: layer.y,
            layerWidth: layer.width,
            layerHeight: layer.height,
            layerScaleX: layer.scale.x,
            layerScaleY: layer.scale.y,
            layerRotation: layer.rotation
        };

        console.log('Started transform with handle:', handleType);
    }

    updateHandleTransform(e) {
        if (!this.isTransformingHandle || !this.transform) return;

        const layer = this.layers[this.currentLayerIndex];
        if (!layer) return;

        const deltaX = e.clientX - this.transformStart.mouseX;
        const deltaY = e.clientY - this.transformStart.mouseY;

        console.log('Updating transform:', this.currentHandle, deltaX, deltaY);

        switch (this.currentHandle) {
            case 'br': // Bottom right
                const newScaleX = Math.max(0.1, (this.transformStart.layerWidth * this.transformStart.layerScaleX + deltaX) / this.transformStart.layerWidth);
                const newScaleY = Math.max(0.1, (this.transformStart.layerHeight * this.transformStart.layerScaleY + deltaY) / this.transformStart.layerHeight);

                if (e.shiftKey) {
                    // Maintain aspect ratio
                    const scale = Math.max(newScaleX, newScaleY);
                    layer.scale.x = scale;
                    layer.scale.y = scale;
                } else {
                    layer.scale.x = newScaleX;
                    layer.scale.y = newScaleY;
                }
                break;

            case 'bl': // Bottom left
                const scaleX_bl = Math.max(0.1, (this.transformStart.layerWidth * this.transformStart.layerScaleX - deltaX) / this.transformStart.layerWidth);
                const scaleY_bl = Math.max(0.1, (this.transformStart.layerHeight * this.transformStart.layerScaleY + deltaY) / this.transformStart.layerHeight);

                if (e.shiftKey) {
                    const scale = Math.max(scaleX_bl, scaleY_bl);
                    layer.scale.x = scale;
                    layer.scale.y = scale;
                    layer.x = this.transformStart.layerX + this.transformStart.layerWidth * this.transformStart.layerScaleX - this.transformStart.layerWidth * scale;
                } else {
                    layer.scale.x = scaleX_bl;
                    layer.scale.y = scaleY_bl;
                    layer.x = this.transformStart.layerX + this.transformStart.layerWidth * this.transformStart.layerScaleX - this.transformStart.layerWidth * scaleX_bl;
                }
                break;

            case 'tr': // Top right
                const scaleX_tr = Math.max(0.1, (this.transformStart.layerWidth * this.transformStart.layerScaleX + deltaX) / this.transformStart.layerWidth);
                const scaleY_tr = Math.max(0.1, (this.transformStart.layerHeight * this.transformStart.layerScaleY - deltaY) / this.transformStart.layerHeight);

                if (e.shiftKey) {
                    const scale = Math.max(scaleX_tr, scaleY_tr);
                    layer.scale.x = scale;
                    layer.scale.y = scale;
                    layer.y = this.transformStart.layerY + this.transformStart.layerHeight * this.transformStart.layerScaleY - this.transformStart.layerHeight * scale;
                } else {
                    layer.scale.x = scaleX_tr;
                    layer.scale.y = scaleY_tr;
                    layer.y = this.transformStart.layerY + this.transformStart.layerHeight * this.transformStart.layerScaleY - this.transformStart.layerHeight * scaleY_tr;
                }
                break;

            case 'tl': // Top left
                const scaleX_tl = Math.max(0.1, (this.transformStart.layerWidth * this.transformStart.layerScaleX - deltaX) / this.transformStart.layerWidth);
                const scaleY_tl = Math.max(0.1, (this.transformStart.layerHeight * this.transformStart.layerScaleY - deltaY) / this.transformStart.layerHeight);

                if (e.shiftKey) {
                    const scale = Math.max(scaleX_tl, scaleY_tl);
                    layer.scale.x = scale;
                    layer.scale.y = scale;
                    layer.x = this.transformStart.layerX + this.transformStart.layerWidth * this.transformStart.layerScaleX - this.transformStart.layerWidth * scale;
                    layer.y = this.transformStart.layerY + this.transformStart.layerHeight * this.transformStart.layerScaleY - this.transformStart.layerHeight * scale;
                } else {
                    layer.scale.x = scaleX_tl;
                    layer.scale.y = scaleY_tl;
                    layer.x = this.transformStart.layerX + this.transformStart.layerWidth * this.transformStart.layerScaleX - this.transformStart.layerWidth * scaleX_tl;
                    layer.y = this.transformStart.layerY + this.transformStart.layerHeight * this.transformStart.layerScaleY - this.transformStart.layerHeight * scaleY_tl;
                }
                break;

            case 'r': // Right
                layer.scale.x = Math.max(0.1, (this.transformStart.layerWidth * this.transformStart.layerScaleX + deltaX) / this.transformStart.layerWidth);
                break;

            case 'l': // Left
                const newScaleX_l = Math.max(0.1, (this.transformStart.layerWidth * this.transformStart.layerScaleX - deltaX) / this.transformStart.layerWidth);
                layer.scale.x = newScaleX_l;
                layer.x = this.transformStart.layerX + this.transformStart.layerWidth * this.transformStart.layerScaleX - this.transformStart.layerWidth * newScaleX_l;
                break;

            case 'b': // Bottom
                layer.scale.y = Math.max(0.1, (this.transformStart.layerHeight * this.transformStart.layerScaleY + deltaY) / this.transformStart.layerHeight);
                break;

            case 't': // Top
                const newScaleY_t = Math.max(0.1, (this.transformStart.layerHeight * this.transformStart.layerScaleY - deltaY) / this.transformStart.layerHeight);
                layer.scale.y = newScaleY_t;
                layer.y = this.transformStart.layerY + this.transformStart.layerHeight * this.transformStart.layerScaleY - this.transformStart.layerHeight * newScaleY_t;
                break;
        }

        this.renderCanvas();
        this.updateTransformHandles();
    }

    endHandleTransform() {
        this.isTransformingHandle = false;
        this.currentHandle = null;
        this.saveHistory();
        console.log('Ended handle transform');
    }
}

const app = new PhotoshopApp();

// Initialize all managers after app is created
if (typeof LayerManager !== 'undefined') {
    app.layerManager = new LayerManager(app);
}

if (typeof ToolsManager !== 'undefined') {
    console.log('🔧 Initializing ToolsManager');
    app.toolsManager = new ToolsManager(app);
    console.log('✅ ToolsManager initialized:', !!app.toolsManager);
} else {
    console.error('❌ ToolsManager not found');
}

if (typeof FiltersManager !== 'undefined') {
    app.filtersManager = new FiltersManager(app);
}

if (typeof TransformManager !== 'undefined') {
    app.transformManager = new TransformManager(app);
}

if (typeof ResizeExportManager !== 'undefined') {
    app.resizeExportManager = new ResizeExportManager(app);
}

if (typeof BorderRadiusManager !== 'undefined') {
    app.borderRadiusManager = new BorderRadiusManager(app);
}