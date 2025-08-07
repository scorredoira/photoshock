class PhotoshopApp {
    constructor() {
        this.canvas = document.getElementById('mainCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.currentTool = 'brush';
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
        this.setupClipboard();
        this.setupDragAndDrop();
        this.updateLayersList();
        this.updateToolProperties();
        this.initializeColors();
        
        // Setup autosave
        this.setupAutosave();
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
                document.querySelectorAll('.tool').forEach(t => t.classList.remove('active'));
                btn.classList.add('active');
                this.currentTool = btn.dataset.tool;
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
        });
        
        document.getElementById('fontSize').addEventListener('input', (e) => {
            this.toolSettings.text.size = parseInt(e.target.value);
        });
        
        document.getElementById('fontBold').addEventListener('change', (e) => {
            this.toolSettings.text.bold = e.target.checked;
        });
        
        document.getElementById('fontItalic').addEventListener('change', (e) => {
            this.toolSettings.text.italic = e.target.checked;
        });
        
        // File menu
        document.getElementById('fileMenu').addEventListener('click', (e) => {
            this.showFileMenu(e);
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
            if (e.ctrlKey || e.metaKey) {
                switch(e.key.toLowerCase()) {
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
                        this.saveImage();
                        break;
                    case 'o':
                        e.preventDefault();
                        document.getElementById('fileInput').click();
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
            } else {
                switch(e.key.toLowerCase()) {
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
                    case 'z':
                        this.selectTool('zoom');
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
                        break;
                    }
                }
            }
        } catch (err) {
            console.log('Failed to read clipboard');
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
    
    loadImageFile(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                this.createLayerFromImage(img, file.name);
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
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
            x: Math.max(0, (this.canvas.width - img.width) / 2), // Center horizontally
            y: Math.max(0, (this.canvas.height - img.height) / 2), // Center vertically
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
        
        // Auto-show transform handles like Photoshop 3.0
        setTimeout(() => {
            this.startTransform();
            this.showStatus('Use handles to resize, Enter to apply, Escape to cancel');
        }, 100);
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
                flatCtx.translate(layer.x + layer.width/2, layer.y + layer.height/2);
                flatCtx.rotate(layer.rotation * Math.PI / 180);
                flatCtx.scale(layer.scale.x, layer.scale.y);
                flatCtx.drawImage(layer.canvas, -layer.width/2, -layer.height/2);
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
    
    renderCanvas() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.ctx.fillStyle = '#ffffff';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        this.layers.forEach((layer, index) => {
            if (layer.visible) {
                this.ctx.save();
                this.ctx.globalAlpha = layer.opacity / 100;
                this.ctx.globalCompositeOperation = this.getCompositeOperation(layer.blendMode);
                
                if (layer.rotation !== 0 || layer.scale.x !== 1 || layer.scale.y !== 1) {
                    this.ctx.translate(layer.x + layer.width * layer.scale.x / 2, layer.y + layer.height * layer.scale.y / 2);
                    this.ctx.rotate(layer.rotation * Math.PI / 180);
                    this.ctx.scale(layer.scale.x, layer.scale.y);
                    this.ctx.drawImage(layer.canvas, -layer.width/2, -layer.height/2);
                } else {
                    this.ctx.drawImage(layer.canvas, layer.x, layer.y, layer.width * layer.scale.x, layer.height * layer.scale.y);
                }
                
                this.ctx.restore();
            }
        });
    }
    
    handleMouseDown(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        // Check if Command/Ctrl is pressed for quick move
        if (e.metaKey || e.ctrlKey) {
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
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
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
        if ((e.metaKey || e.ctrlKey) && !this.isDrawing) {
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
        
        const ctx = layer.canvas.getContext('2d');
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
        const text = prompt('Enter text:');
        if (!text) return;
        
        const layer = this.layers[this.currentLayerIndex];
        if (!layer || layer.locked) return;
        
        const ctx = layer.canvas.getContext('2d');
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = this.toolSettings.text.color;
        
        let fontStr = '';
        if (this.toolSettings.text.italic) fontStr += 'italic ';
        if (this.toolSettings.text.bold) fontStr += 'bold ';
        fontStr += `${this.toolSettings.text.size}px ${this.toolSettings.text.font}`;
        
        ctx.font = fontStr;
        ctx.fillText(text, x - layer.x, y - layer.y);
        
        this.renderCanvas();
        this.saveHistory();
    }
    
    selectTool(tool) {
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
            'zoom': 'zoom-in',
            'hand': 'grab'
        };
        
        this.canvas.style.cursor = cursors[this.currentTool] || 'default';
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
            
            item.innerHTML = `
                <div class="layer-visibility ${layer.visible ? 'visible' : ''}" data-index="${index}"></div>
                <div class="layer-thumbnail"></div>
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
        this.layers[index].visible = !this.layers[index].visible;
        this.updateLayersList();
        this.renderCanvas();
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
        alert('startLayerRename called!'); // DEBUG
        console.log('nameElement:', nameElement);
        console.log('nameElement parent:', nameElement.parentNode);
        
        const layer = this.layers[layerIndex];
        if (!layer) return;
        
        // Check if already in rename mode
        if (nameElement.querySelector('input')) {
            return;
        }
        
        // Store original content
        const originalText = nameElement.textContent;
        console.log('Original text:', originalText);
        
        // Create input field
        const input = document.createElement('input');
        input.type = 'text';
        input.value = layer.name;
        input.className = 'layer-rename-input';
        input.style.cssText = `
            width: 100%;
            background: #fff !important;
            border: 2px solid #ff0000 !important;
            padding: 2px 4px;
            font-size: 12px;
            color: #000 !important;
            outline: none;
            box-sizing: border-box;
            font-family: inherit;
        `;
        
        // Replace the text content with the input
        console.log('About to replace innerHTML');
        nameElement.innerHTML = '';
        nameElement.appendChild(input);
        console.log('Input added to nameElement');
        console.log('nameElement after adding input:', nameElement);
        console.log('nameElement innerHTML:', nameElement.innerHTML);
        
        // Make nameElement very visible for debugging and override CSS
        nameElement.style.backgroundColor = '#00ff00';
        nameElement.style.border = '3px solid #ff00ff';
        nameElement.style.overflow = 'visible';
        nameElement.style.whiteSpace = 'normal';
        nameElement.style.height = 'auto';
        nameElement.style.minHeight = '20px';
        
        // Select all text and focus
        setTimeout(() => {
            input.select();
            input.focus();
            console.log('Input focused');
        }, 10);
        
        // Handle input events
        const finishRename = (save = true) => {
            if (save && input.value.trim() !== '') {
                layer.name = input.value.trim();
                this.saveHistory();
            }
            
            // Restore original text content
            nameElement.innerHTML = layer.name;
            
            // Re-add the double click handler to the restored element
            nameElement.addEventListener('dblclick', (e) => {
                e.stopPropagation();
                e.preventDefault();
                this.startLayerRename(layerIndex, nameElement);
            });
        };
        
        // Save on Enter or blur
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                finishRename(true);
            } else if (e.key === 'Escape') {
                e.preventDefault();
                finishRename(false);
            }
        });
        
        input.addEventListener('blur', () => {
            finishRename(true);
        });
        
        // Prevent layer selection when clicking input
        input.addEventListener('click', (e) => {
            e.stopPropagation();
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
            currentLayerIndex: this.currentLayerIndex
        };
        
        this.history.push(state);
        
        if (this.history.length > this.maxHistory) {
            this.history.shift();
        } else {
            this.historyStep++;
        }
        
        this.updateHistoryList();
        
        // Mark as changed for next autosave
        this.hasChanges = true;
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
            
            localStorage.setItem('photoshop3_project', JSON.stringify(state));
            localStorage.setItem('photoshop3_lastSave', Date.now().toString());
            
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
            const savedState = localStorage.getItem('photoshop3_project');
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
                this.canvas.style.transform = `scale(${this.zoom})`;
                document.getElementById('zoomLevel').textContent = Math.round(this.zoom * 100) + '%';
                
                // Show restore message
                const lastSave = localStorage.getItem('photoshop3_lastSave');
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
            localStorage.removeItem('photoshop3_project');
            localStorage.removeItem('photoshop3_lastSave');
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
        
        const lastSave = localStorage.getItem('photoshop3_lastSave');
        const hasSavedData = localStorage.getItem('photoshop3_project');
        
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
        switch(action) {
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
    
    newProject() {
        if (confirm('Create new project? Current work will be saved to localStorage.')) {
            this.saveToLocalStorage();
            
            // Reset everything
            this.layers = [];
            this.currentLayerIndex = 0;
            this.history = [];
            this.historyStep = -1;
            this.zoom = 1;
            
            // Create new canvas
            const width = prompt('Canvas width:', '800') || '800';
            const height = prompt('Canvas height:', '600') || '600';
            
            this.canvas.width = parseInt(width);
            this.canvas.height = parseInt(height);
            
            this.createInitialLayer();
            this.updateLayersList();
            this.renderCanvas();
            
            document.getElementById('canvasWidth').textContent = width;
            document.getElementById('canvasHeight').textContent = height;
            document.getElementById('zoomLevel').textContent = '100%';
            this.canvas.style.transform = 'scale(1)';
            
            this.showStatus('New project created');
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
        
        switch(this.currentHandle) {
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