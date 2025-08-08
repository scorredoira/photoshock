class ToolsManager {
    constructor(app) {
        this.app = app;
        this.cropArea = null;
        this.cropBounds = null;
        this.cropHandles = null;
        this.resizingCrop = false;
        this.currentCropHandle = null;
        this.movingCrop = false;
        this.cropMoveStartX = 0;
        this.cropMoveStartY = 0;
        this.cropStartBounds = null;
        this.cropResizeStartX = 0;
        this.cropResizeStartY = 0;
        this.selection = null;
        this.selectionBounds = null;
        this.originalSelectionBounds = null;
        this.selectedContent = null;
        this.hasBeenMoved = false;
        this.contentPosition = null;
        this.movingSelection = false;
        this.isContentMove = false;
        this.selectionMoveStartX = 0;
        this.selectionMoveStartY = 0;
        this.movingLayer = false;
        this.moveStartX = 0;
        this.moveStartY = 0;
        this.setupAdvancedTools();
    }

    setupAdvancedTools() {
        this.setupMoveTool();
        this.setupCropTool();
        this.setupSelectionTool();
        this.setupHandTool();
    }

    setupMoveTool() {
        const canvas = this.app.canvas;

        canvas.addEventListener('mousedown', (e) => {
            if (this.app.currentTool !== 'move') return;

            const rect = canvas.getBoundingClientRect();
            const zoom = this.app.zoom || 1;
            const x = (e.clientX - rect.left) / zoom;
            const y = (e.clientY - rect.top) / zoom;

            const layer = this.app.layers[this.app.currentLayerIndex];
            if (!layer || layer.locked) return;

            // If there's a selection with content, move the selection content instead of the layer
            if (this.selectionBounds && this.selectedContent) {
                // Check if click is inside selection bounds
                if (x >= this.selectionBounds.x && 
                    x <= this.selectionBounds.x + this.selectionBounds.width &&
                    y >= this.selectionBounds.y && 
                    y <= this.selectionBounds.y + this.selectionBounds.height) {
                    
                    // Start moving selection content
                    this.isContentMove = true;
                    this.movingSelection = true;
                    this.selectionMoveStartX = x;
                    this.selectionMoveStartY = y;
                    canvas.style.cursor = 'grabbing';
                    return;
                }
            }

            // Default behavior: move entire layer
            this.movingLayer = true;
            this.moveStartX = x - layer.x;
            this.moveStartY = y - layer.y;

            canvas.style.cursor = 'grabbing';
        });

        canvas.addEventListener('mousemove', (e) => {
            if (this.app.currentTool !== 'move') return;
            
            const rect = canvas.getBoundingClientRect();
            const zoom = this.app.zoom || 1;
            const x = (e.clientX - rect.left) / zoom;
            const y = (e.clientY - rect.top) / zoom;

            // Handle selection content movement
            if (this.movingSelection && this.isContentMove) {
                const deltaX = x - this.selectionMoveStartX;
                const deltaY = y - this.selectionMoveStartY;
                
                // Clear original area only on first move
                if (!this.hasBeenMoved) {
                    this.clearOriginalArea();
                    this.hasBeenMoved = true;
                }
                
                // Move the selection rectangle to follow the content
                if (this.selectionBounds) {
                    this.selectionBounds.x = this.originalSelectionBounds.x + deltaX;
                    this.selectionBounds.y = this.originalSelectionBounds.y + deltaY;
                    this.updateSelectionVisual();
                }
                
                // Update content position
                this.contentPosition = {
                    x: this.originalSelectionBounds.x + deltaX,
                    y: this.originalSelectionBounds.y + deltaY
                };
                
                this.app.renderCanvas();
                return;
            }
            
            // Handle layer movement
            if (this.movingLayer) {
                const layer = this.app.layers[this.app.currentLayerIndex];
                if (!layer) return;

                layer.x = x - this.moveStartX;
                layer.y = y - this.moveStartY;

                this.app.renderCanvas();

                if (this.app.transform) {
                    this.app.updateTransformHandles();
                }
            }
        });

        canvas.addEventListener('mouseup', () => {
            if (this.movingSelection && this.isContentMove) {
                this.movingSelection = false;
                this.isContentMove = false;
                canvas.style.cursor = 'move';
                // Don't save history yet - user can still move or commit
            } else if (this.movingLayer) {
                this.movingLayer = false;
                canvas.style.cursor = 'move';
                this.app.saveHistory();
            }
        });
    }

    setupCropTool() {
        const canvas = this.app.canvas;
        let cropStartX, cropStartY;
        let cropping = false;

        canvas.addEventListener('mousedown', (e) => {
            if (this.app.currentTool !== 'crop') return;

            const canvasWrapper = document.getElementById('canvasWrapper');
            const wrapperRect = canvasWrapper.getBoundingClientRect();
            const zoom = this.app.zoom || 1;
            
            // Handles are managed by their own event listeners, so we don't need to check here
            
            // If there's an existing crop area, handle clicks on it
            if (this.cropBounds) {
                const wrapperX = e.clientX - wrapperRect.left;
                const wrapperY = e.clientY - wrapperRect.top;
                const canvasOffsetX = (wrapperRect.width - this.app.canvas.width * zoom) / 2;
                const canvasOffsetY = (wrapperRect.height - this.app.canvas.height * zoom) / 2;
                
                // Check if clicking inside crop area
                const cropVisualX = this.cropBounds.x * zoom + canvasOffsetX;
                const cropVisualY = this.cropBounds.y * zoom + canvasOffsetY;
                const cropVisualWidth = this.cropBounds.width * zoom;
                const cropVisualHeight = this.cropBounds.height * zoom;
                
                if (wrapperX >= cropVisualX && wrapperX <= cropVisualX + cropVisualWidth &&
                    wrapperY >= cropVisualY && wrapperY <= cropVisualY + cropVisualHeight) {
                    
                    // Regular click inside crop area moves it (like Photoshop 3.0)
                    this.movingCrop = true;
                    this.cropMoveStartX = wrapperX;
                    this.cropMoveStartY = wrapperY;
                    this.cropStartBounds = {
                        x: this.cropBounds.x,
                        y: this.cropBounds.y,
                        width: this.cropBounds.width,
                        height: this.cropBounds.height
                    };
                    this.app.showStatus('Moving crop area');
                    return;
                }
                // If clicking outside existing crop area, clear it and create new one
            }

            // Get coordinates relative to wrapper
            const wrapperX = e.clientX - wrapperRect.left;
            const wrapperY = e.clientY - wrapperRect.top;
            
            // Convert to visual coordinates
            cropStartX = wrapperX;
            cropStartY = wrapperY;
            cropping = true;

            // Clear existing crop area
            this.clearCropArea();
            
            // Clear any existing selection when starting crop
            if (this.selection) {
                this.selection.remove();
                this.clearSelectionState();
            }

            // Create new crop area
            this.cropArea = document.createElement('div');
            this.cropArea.style.position = 'absolute';
            this.cropArea.style.border = '2px dashed #000';
            this.cropArea.style.background = 'rgba(0, 0, 0, 0.3)';
            this.cropArea.style.pointerEvents = 'none';
            this.cropArea.className = 'crop-area';
            canvasWrapper.appendChild(this.cropArea);
        });

        canvas.addEventListener('mousemove', (e) => {
            if (this.app.currentTool !== 'crop') return;
            
            const canvasWrapper = document.getElementById('canvasWrapper');
            const wrapperRect = canvasWrapper.getBoundingClientRect();
            const zoom = this.app.zoom || 1;

            // Handle resizing crop area (managed by global event listeners now)
            if (this.resizingCrop) {
                return; // Skip - handled by global listeners
            }
            
            // Handle moving existing crop area
            if (this.movingCrop) {
                const currentX = e.clientX - wrapperRect.left;
                const currentY = e.clientY - wrapperRect.top;
                
                const deltaX = currentX - this.cropMoveStartX;
                const deltaY = currentY - this.cropMoveStartY;
                
                // Update crop bounds (in canvas coordinates)
                const canvasOffsetX = (wrapperRect.width - this.app.canvas.width * zoom) / 2;
                const canvasOffsetY = (wrapperRect.height - this.app.canvas.height * zoom) / 2;
                
                this.cropBounds.x = this.cropStartBounds.x + deltaX / zoom;
                this.cropBounds.y = this.cropStartBounds.y + deltaY / zoom;
                
                // Keep crop within canvas bounds
                this.cropBounds.x = Math.max(0, Math.min(this.app.canvas.width - this.cropBounds.width, this.cropBounds.x));
                this.cropBounds.y = Math.max(0, Math.min(this.app.canvas.height - this.cropBounds.height, this.cropBounds.y));
                
                // Update visual elements
                this.updateCropVisuals();
                return;
            }
            
            // Handle creating new crop area
            if (cropping) {
                const currentX = e.clientX - wrapperRect.left;
                const currentY = e.clientY - wrapperRect.top;

                const x = Math.min(cropStartX, currentX);
                const y = Math.min(cropStartY, currentY);
                const width = Math.abs(currentX - cropStartX);
                const height = Math.abs(currentY - cropStartY);

                this.cropArea.style.left = x + 'px';
                this.cropArea.style.top = y + 'px';
                this.cropArea.style.width = width + 'px';
                this.cropArea.style.height = height + 'px';
            }
        });

        canvas.addEventListener('mouseup', (e) => {
            if (this.app.currentTool !== 'crop') return;
            
            // Handle end of crop area resizing (managed by global event listeners now)
            if (this.resizingCrop) {
                return; // Skip - handled by global listeners
            }
            
            // Handle end of crop area movement
            if (this.movingCrop) {
                this.movingCrop = false;
                this.app.showStatus('Press Enter to apply crop, Escape to cancel');
                return;
            }
            
            if (!cropping) return;

            cropping = false;

            const canvasWrapper = document.getElementById('canvasWrapper');
            const wrapperRect = canvasWrapper.getBoundingClientRect();
            const zoom = this.app.zoom || 1;

            const currentX = e.clientX - wrapperRect.left;
            const currentY = e.clientY - wrapperRect.top;

            const x = Math.min(cropStartX, currentX);
            const y = Math.min(cropStartY, currentY);
            const width = Math.abs(currentX - cropStartX);
            const height = Math.abs(currentY - cropStartY);

            // Only create crop bounds if area is significant
            if (width > 10 && height > 10) {
                // Convert visual coordinates to canvas coordinates
                const canvasOffsetX = (wrapperRect.width - this.app.canvas.width * zoom) / 2;
                const canvasOffsetY = (wrapperRect.height - this.app.canvas.height * zoom) / 2;
                
                this.cropBounds = {
                    x: (x - canvasOffsetX) / zoom,
                    y: (y - canvasOffsetY) / zoom,
                    width: width / zoom,
                    height: height / zoom
                };

                this.createCropHandles();
                this.setupCropKeyboard();
                this.app.showStatus('Press Enter to apply crop, Escape to cancel');
            } else {
                this.clearCropArea();
            }
        });
    }

    applyCrop(x, y, width, height) {
        const newCanvas = document.createElement('canvas');
        newCanvas.width = width;
        newCanvas.height = height;
        const newCtx = newCanvas.getContext('2d');

        newCtx.drawImage(this.app.canvas, x, y, width, height, 0, 0, width, height);

        this.app.canvas.width = width;
        this.app.canvas.height = height;
        this.app.ctx.drawImage(newCanvas, 0, 0);

        this.app.layers.forEach(layer => {
            const layerCanvas = document.createElement('canvas');
            layerCanvas.width = width;
            layerCanvas.height = height;
            const layerCtx = layerCanvas.getContext('2d');

            if (layer.x < x + width && layer.x + layer.width > x &&
                layer.y < y + height && layer.y + layer.height > y) {

                const sx = Math.max(0, x - layer.x);
                const sy = Math.max(0, y - layer.y);
                const sw = Math.min(layer.width, x + width - layer.x) - sx;
                const sh = Math.min(layer.height, y + height - layer.y) - sy;
                const dx = Math.max(0, layer.x - x);
                const dy = Math.max(0, layer.y - y);

                layerCtx.drawImage(layer.canvas, sx, sy, sw, sh, dx, dy, sw, sh);

                layer.canvas = layerCanvas;
                layer.x = dx;
                layer.y = dy;
                layer.width = layerCanvas.width;
                layer.height = layerCanvas.height;
            } else {
                layer.canvas = layerCanvas;
                layer.x = 0;
                layer.y = 0;
                layer.width = layerCanvas.width;
                layer.height = layerCanvas.height;
            }
        });

        this.app.saveHistory();
        this.app.renderCanvas();

        document.getElementById('canvasWidth').textContent = width;
        document.getElementById('canvasHeight').textContent = height;
    }
    
    clearCropArea() {
        if (this.cropArea) {
            this.cropArea.remove();
            this.cropArea = null;
        }
        if (this.cropHandles) {
            this.cropHandles.remove();
            this.cropHandles = null;
        }
        this.cropBounds = null;
        this.resizingCrop = false;
        this.currentCropHandle = null;
        this.movingCrop = false;
        this.cropMoveStartX = 0;
        this.cropMoveStartY = 0;
        this.cropStartBounds = null;
        this.cropResizeStartX = 0;
        this.cropResizeStartY = 0;
    }
    
    createCropHandles() {
        if (this.cropHandles) {
            this.cropHandles.remove();
        }
        
        const canvasWrapper = document.getElementById('canvasWrapper');
        const zoom = this.app.zoom || 1;
        
        // Create handles container
        this.cropHandles = document.createElement('div');
        this.cropHandles.className = 'crop-handles';
        this.cropHandles.style.position = 'absolute';
        this.cropHandles.style.pointerEvents = 'none';
        
        // Calculate visual position
        const wrapperRect = canvasWrapper.getBoundingClientRect();
        const canvasOffsetX = (wrapperRect.width - this.app.canvas.width * zoom) / 2;
        const canvasOffsetY = (wrapperRect.height - this.app.canvas.height * zoom) / 2;
        
        const visualX = this.cropBounds.x * zoom + canvasOffsetX;
        const visualY = this.cropBounds.y * zoom + canvasOffsetY;
        const visualWidth = this.cropBounds.width * zoom;
        const visualHeight = this.cropBounds.height * zoom;
        
        this.cropHandles.style.left = visualX + 'px';
        this.cropHandles.style.top = visualY + 'px';
        this.cropHandles.style.width = visualWidth + 'px';
        this.cropHandles.style.height = visualHeight + 'px';
        
        // Create 8 handles (corners + sides)
        const handlePositions = [
            { name: 'tl', x: -3, y: -3, cursor: 'nw-resize' },
            { name: 'tr', x: visualWidth - 3, y: -3, cursor: 'ne-resize' },
            { name: 'bl', x: -3, y: visualHeight - 3, cursor: 'sw-resize' },
            { name: 'br', x: visualWidth - 3, y: visualHeight - 3, cursor: 'se-resize' },
            { name: 't', x: visualWidth / 2 - 3, y: -3, cursor: 'n-resize' },
            { name: 'r', x: visualWidth - 3, y: visualHeight / 2 - 3, cursor: 'e-resize' },
            { name: 'b', x: visualWidth / 2 - 3, y: visualHeight - 3, cursor: 's-resize' },
            { name: 'l', x: -3, y: visualHeight / 2 - 3, cursor: 'w-resize' }
        ];
        
        handlePositions.forEach(pos => {
            const handle = document.createElement('div');
            handle.className = 'crop-handle';
            handle.dataset.handle = pos.name;
            handle.style.position = 'absolute';
            handle.style.left = pos.x + 'px';
            handle.style.top = pos.y + 'px';
            handle.style.width = '6px';
            handle.style.height = '6px';
            handle.style.background = '#fff';
            handle.style.border = '1px solid #000';
            handle.style.pointerEvents = 'auto';
            handle.style.cursor = pos.cursor;
            
            // Add direct event listener to handle
            handle.addEventListener('mousedown', (e) => {
                e.stopPropagation();
                e.preventDefault();
                this.startCropResize(e, pos.name);
            });
            
            this.cropHandles.appendChild(handle);
        });
        
        canvasWrapper.appendChild(this.cropHandles);
    }
    
    setupCropKeyboard() {
        const keydownHandler = (e) => {
            if (!this.cropBounds || this.app.currentTool !== 'crop') return;
            
            if (e.key === 'Enter') {
                this.applyCrop(this.cropBounds.x, this.cropBounds.y, this.cropBounds.width, this.cropBounds.height);
                this.clearCropArea();
                this.app.showStatus('Crop applied');
                document.removeEventListener('keydown', keydownHandler);
                e.preventDefault();
            } else if (e.key === 'Escape') {
                this.clearCropArea();
                this.app.showStatus('Crop cancelled');
                document.removeEventListener('keydown', keydownHandler);
                e.preventDefault();
            }
        };
        
        document.addEventListener('keydown', keydownHandler);
    }
    
    checkCropHandleClick(e) {
        if (!this.cropHandles) return false;
        
        const handles = this.cropHandles.querySelectorAll('.crop-handle');
        for (let handle of handles) {
            const rect = handle.getBoundingClientRect();
            if (e.clientX >= rect.left && e.clientX <= rect.right &&
                e.clientY >= rect.top && e.clientY <= rect.bottom) {
                this.startCropResize(e, handle.dataset.handle);
                return true;
            }
        }
        return false;
    }
    
    startCropResize(e, handleType) {
        this.resizingCrop = true;
        this.currentCropHandle = handleType;
        
        // Store initial state for resize
        const canvasWrapper = document.getElementById('canvasWrapper');
        const wrapperRect = canvasWrapper.getBoundingClientRect();
        
        this.cropResizeStartX = e.clientX - wrapperRect.left;
        this.cropResizeStartY = e.clientY - wrapperRect.top;
        this.cropStartBounds = {
            x: this.cropBounds.x,
            y: this.cropBounds.y,
            width: this.cropBounds.width,
            height: this.cropBounds.height
        };
        
        // Add global event listeners for drag
        const handleMouseMove = (moveE) => {
            if (!this.resizingCrop) return;
            
            const zoom = this.app.zoom || 1;
            const currentX = moveE.clientX - wrapperRect.left;
            const currentY = moveE.clientY - wrapperRect.top;
            
            const deltaX = (currentX - this.cropResizeStartX) / zoom;
            const deltaY = (currentY - this.cropResizeStartY) / zoom;
            
            this.resizeCropBounds(deltaX, deltaY);
            this.updateCropVisuals();
        };
        
        const handleMouseUp = () => {
            this.resizingCrop = false;
            this.currentCropHandle = null;
            this.app.showStatus('Press Enter to apply crop, Escape to cancel');
            
            // Remove global event listeners
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('mouseup', handleMouseUp);
        };
        
        // Add global event listeners
        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', handleMouseUp);
        
        this.app.showStatus('Drag to resize crop area');
        e.stopPropagation();
        e.preventDefault();
    }
    
    updateCropVisuals() {
        if (!this.cropBounds || !this.cropArea || !this.cropHandles) return;
        
        const canvasWrapper = document.getElementById('canvasWrapper');
        const wrapperRect = canvasWrapper.getBoundingClientRect();
        const zoom = this.app.zoom || 1;
        
        // Calculate visual position
        const canvasOffsetX = (wrapperRect.width - this.app.canvas.width * zoom) / 2;
        const canvasOffsetY = (wrapperRect.height - this.app.canvas.height * zoom) / 2;
        
        const visualX = this.cropBounds.x * zoom + canvasOffsetX;
        const visualY = this.cropBounds.y * zoom + canvasOffsetY;
        const visualWidth = this.cropBounds.width * zoom;
        const visualHeight = this.cropBounds.height * zoom;
        
        // Update crop area
        this.cropArea.style.left = visualX + 'px';
        this.cropArea.style.top = visualY + 'px';
        this.cropArea.style.width = visualWidth + 'px';
        this.cropArea.style.height = visualHeight + 'px';
        
        // Update handles container
        this.cropHandles.style.left = visualX + 'px';
        this.cropHandles.style.top = visualY + 'px';
        this.cropHandles.style.width = visualWidth + 'px';
        this.cropHandles.style.height = visualHeight + 'px';
        
        // Update individual handles positions
        const handlePositions = [
            { name: 'tl', x: -3, y: -3 },
            { name: 'tr', x: visualWidth - 3, y: -3 },
            { name: 'bl', x: -3, y: visualHeight - 3 },
            { name: 'br', x: visualWidth - 3, y: visualHeight - 3 },
            { name: 't', x: visualWidth / 2 - 3, y: -3 },
            { name: 'r', x: visualWidth - 3, y: visualHeight / 2 - 3 },
            { name: 'b', x: visualWidth / 2 - 3, y: visualHeight - 3 },
            { name: 'l', x: -3, y: visualHeight / 2 - 3 }
        ];
        
        handlePositions.forEach(pos => {
            const handle = this.cropHandles.querySelector(`[data-handle="${pos.name}"]`);
            if (handle) {
                handle.style.left = pos.x + 'px';
                handle.style.top = pos.y + 'px';
            }
        });
    }
    
    resizeCropBounds(deltaX, deltaY) {
        if (!this.cropStartBounds || !this.currentCropHandle) return;
        
        const minSize = 10; // Minimum crop size
        
        // Calculate new bounds based on handle type
        let newX = this.cropStartBounds.x;
        let newY = this.cropStartBounds.y;
        let newWidth = this.cropStartBounds.width;
        let newHeight = this.cropStartBounds.height;
        
        switch (this.currentCropHandle) {
            case 'tl': // Top-left
                newX = this.cropStartBounds.x + deltaX;
                newY = this.cropStartBounds.y + deltaY;
                newWidth = this.cropStartBounds.width - deltaX;
                newHeight = this.cropStartBounds.height - deltaY;
                break;
            case 'tr': // Top-right
                newY = this.cropStartBounds.y + deltaY;
                newWidth = this.cropStartBounds.width + deltaX;
                newHeight = this.cropStartBounds.height - deltaY;
                break;
            case 'bl': // Bottom-left
                newX = this.cropStartBounds.x + deltaX;
                newWidth = this.cropStartBounds.width - deltaX;
                newHeight = this.cropStartBounds.height + deltaY;
                break;
            case 'br': // Bottom-right
                newWidth = this.cropStartBounds.width + deltaX;
                newHeight = this.cropStartBounds.height + deltaY;
                break;
            case 't': // Top
                newY = this.cropStartBounds.y + deltaY;
                newHeight = this.cropStartBounds.height - deltaY;
                break;
            case 'r': // Right
                newWidth = this.cropStartBounds.width + deltaX;
                break;
            case 'b': // Bottom
                newHeight = this.cropStartBounds.height + deltaY;
                break;
            case 'l': // Left
                newX = this.cropStartBounds.x + deltaX;
                newWidth = this.cropStartBounds.width - deltaX;
                break;
        }
        
        // Ensure minimum size
        if (newWidth < minSize || newHeight < minSize) return;
        
        // Keep within canvas bounds
        newX = Math.max(0, newX);
        newY = Math.max(0, newY);
        newWidth = Math.min(newWidth, this.app.canvas.width - newX);
        newHeight = Math.min(newHeight, this.app.canvas.height - newY);
        
        // Apply new bounds
        this.cropBounds.x = newX;
        this.cropBounds.y = newY;
        this.cropBounds.width = newWidth;
        this.cropBounds.height = newHeight;
    }

    setupSelectionTool() {
        const canvas = this.app.canvas;
        let selectStartX, selectStartY;
        let selecting = false;
        let finalSelectionBounds = null;

        canvas.addEventListener('mousedown', (e) => {
            if (this.app.currentTool !== 'select') return;

            // Get coordinates relative to canvas, accounting for zoom
            const canvasRect = canvas.getBoundingClientRect();
            const zoom = this.app.zoom || 1;
            
            // Adjust for zoom transformation
            selectStartX = (e.clientX - canvasRect.left) / zoom;
            selectStartY = (e.clientY - canvasRect.top) / zoom;
            
            // Check if we should move existing selection content with Cmd/Ctrl
            if ((e.ctrlKey || e.metaKey) && this.selectionBounds && this.selectedContent) {
                // Check if click is inside selection bounds
                if (selectStartX >= this.selectionBounds.x && 
                    selectStartX <= this.selectionBounds.x + this.selectionBounds.width &&
                    selectStartY >= this.selectionBounds.y && 
                    selectStartY <= this.selectionBounds.y + this.selectionBounds.height) {
                    
                    // Start moving selection content instead of creating new selection
                    this.isContentMove = true;
                    this.movingSelection = true;
                    this.selectionMoveStartX = selectStartX;
                    this.selectionMoveStartY = selectStartY;
                    return;
                }
            }
            
            selecting = true;

            // Clear previous selection (don't auto-commit on new selection)
            if (this.selection) {
                this.selection.remove();
                this.clearSelectionState();
            }

            this.selection = document.createElement('div');
            this.selection.style.position = 'absolute';
            this.selection.style.border = '1px dashed #000';
            this.selection.style.pointerEvents = 'none';
            this.selection.className = 'selection-box';

            const style = document.createElement('style');
            style.textContent = `
                @keyframes marching-ants {
                    0% { background-position: 0 0, 0 0, 0 0, 0 0; }
                    100% { background-position: 8px 0, -8px 0, 0 8px, 0 -8px; }
                }
            `;
            document.head.appendChild(style);

            this.selection.style.backgroundImage = `
                linear-gradient(90deg, #000 50%, transparent 50%),
                linear-gradient(90deg, #000 50%, transparent 50%),
                linear-gradient(0deg, #000 50%, transparent 50%),
                linear-gradient(0deg, #000 50%, transparent 50%)
            `;
            this.selection.style.backgroundSize = '8px 1px, 8px 1px, 1px 8px, 1px 8px';
            this.selection.style.backgroundPosition = '0 0, 0 100%, 0 0, 100% 0';
            this.selection.style.backgroundRepeat = 'repeat-x, repeat-x, repeat-y, repeat-y';
            this.selection.style.animation = 'marching-ants 0.5s linear infinite';

            document.getElementById('canvasWrapper').appendChild(this.selection);
        });

        canvas.addEventListener('mousemove', (e) => {
            if (!selecting || this.app.currentTool !== 'select') return;

            // Get coordinates relative to canvas, accounting for zoom
            const canvasRect = canvas.getBoundingClientRect();
            const zoom = this.app.zoom || 1;
            const currentX = (e.clientX - canvasRect.left) / zoom;
            const currentY = (e.clientY - canvasRect.top) / zoom;

            const x = Math.min(selectStartX, currentX);
            const y = Math.min(selectStartY, currentY);
            const width = Math.abs(currentX - selectStartX);
            const height = Math.abs(currentY - selectStartY);


            // Convert canvas coordinates to wrapper coordinates for visual positioning
            // The selection rectangle needs to be positioned considering the zoom
            const wrapperRect = document.getElementById('canvasWrapper').getBoundingClientRect();
            const offsetX = canvasRect.left - wrapperRect.left;
            const offsetY = canvasRect.top - wrapperRect.top;
            
            // Apply zoom to the visual position
            const visualX = x * zoom + offsetX;
            const visualY = y * zoom + offsetY;
            const visualWidth = width * zoom;
            const visualHeight = height * zoom;
            
            
            this.selection.style.left = visualX + 'px';
            this.selection.style.top = visualY + 'px';
            this.selection.style.width = visualWidth + 'px';
            this.selection.style.height = visualHeight + 'px';
            
            // Store the final bounds directly
            finalSelectionBounds = {x, y, width, height};
        });

        canvas.addEventListener('mouseup', () => {
            if (selecting && this.app.currentTool === 'select') {
                selecting = false;
                this.setupSelectionMove(finalSelectionBounds);
            }
        });
    }

    setupSelectionMove(bounds) {
        if (!this.selection || !bounds) return;
        
        // Use the bounds passed directly from mouse event
        this.selectionBounds = {
            x: bounds.x,
            y: bounds.y,
            width: bounds.width,
            height: bounds.height
        };
        
        // Add resize handles to the selection
        this.addSelectionHandles();
        
        // Extract selected content from current layer
        this.extractSelectedContent();
        
        // Setup mouse events for moving selection
        const canvas = this.app.canvas;
        
        const mouseDownHandler = (e) => {
            if (this.app.currentTool !== 'select') return;
            
            const rect = canvas.getBoundingClientRect();
            const zoom = this.app.zoom || 1;
            const x = (e.clientX - rect.left) / zoom;
            const y = (e.clientY - rect.top) / zoom;
            
            // Check if click is inside selection
            if (x >= this.selectionBounds.x && x <= this.selectionBounds.x + this.selectionBounds.width &&
                y >= this.selectionBounds.y && y <= this.selectionBounds.y + this.selectionBounds.height) {
                
                this.movingSelection = true;
                this.isContentMove = e.ctrlKey || e.metaKey; // PS 3.0 behavior
                
                if (this.isContentMove) {
                    // Cmd/Ctrl + drag: Move CONTENT
                    this.selectionMoveStartX = x - this.contentPosition.x;
                    this.selectionMoveStartY = y - this.contentPosition.y;
                } else {
                    // Normal drag: Move SELECTION RECTANGLE
                    this.selectionMoveStartX = x - this.selectionBounds.x;
                    this.selectionMoveStartY = y - this.selectionBounds.y;
                }
                
                canvas.style.cursor = 'move';
                e.preventDefault();
            }
        };
        
        const mouseMoveHandler = (e) => {
            if (!this.movingSelection || this.app.currentTool !== 'select') return;
            
            const rect = canvas.getBoundingClientRect();
            const zoom = this.app.zoom || 1;
            const x = (e.clientX - rect.left) / zoom;
            const y = (e.clientY - rect.top) / zoom;
            
            if (this.isContentMove) {
                // Cmd/Ctrl + drag: Move CONTENT and selection rectangle together (PS 3.0 behavior)
                this.contentPosition.x = x - this.selectionMoveStartX;
                this.contentPosition.y = y - this.selectionMoveStartY;
                
                // Clear original area only on first move
                if (!this.hasBeenMoved) {
                    this.clearOriginalArea();
                    this.hasBeenMoved = true;
                }
                
                // Move the selection rectangle to follow the content
                this.selectionBounds.x = this.contentPosition.x;
                this.selectionBounds.y = this.contentPosition.y;
                
                console.log('DEBUG: Updating selection visual with bounds:', this.selectionBounds);
                this.updateSelectionVisual();
                console.log('DEBUG: Selection element style after update:', 
                           this.selection ? this.selection.style.left + ', ' + this.selection.style.top : 'NO SELECTION ELEMENT');
                
                // Redraw canvas with moved content
                this.drawMovingContent();
            } else {
                // Normal drag: Move SELECTION RECTANGLE ONLY (not content)
                const newX = x - this.selectionMoveStartX;
                const newY = y - this.selectionMoveStartY;
                
                this.selectionBounds.x = newX;
                this.selectionBounds.y = newY;
                
                // Update visual selection rectangle
                this.updateSelectionVisual();
                
                // Don't re-extract content, keep the original selected content
                // Just redraw to maintain visual consistency
                this.app.renderCanvas();
            }
        };
        
        const mouseUpHandler = () => {
            if (this.movingSelection) {
                this.movingSelection = false;
                canvas.style.cursor = 'crosshair';
                // Don't apply automatically - keep selection active
                // User must press Enter to commit or Escape to cancel
            }
        };
        
        // Remove existing handlers to avoid duplicates
        canvas.removeEventListener('mousedown', mouseDownHandler);
        canvas.removeEventListener('mousemove', mouseMoveHandler);
        canvas.removeEventListener('mouseup', mouseUpHandler);
        
        // Add new handlers
        canvas.addEventListener('mousedown', mouseDownHandler);
        canvas.addEventListener('mousemove', mouseMoveHandler);
        canvas.addEventListener('mouseup', mouseUpHandler);
        
        // Add keyboard handlers for Enter and Escape
        const keydownHandler = (e) => {
            if (!this.selectedContent || this.app.currentTool !== 'select') return;
            
            if (e.key === 'Enter') {
                this.commitSelection();
                e.preventDefault();
            } else if (e.key === 'Escape') {
                this.cancelSelection();
                e.preventDefault();
            }
        };
        
        document.addEventListener('keydown', keydownHandler);
    }
    
    addSelectionHandles() {
        if (!this.selection) return;
        
        // Remove existing handles
        this.selection.querySelectorAll('.selection-handle').forEach(h => h.remove());
        
        // Create 8 handles: 4 corners + 4 sides
        const handles = ['tl', 'tr', 'bl', 'br', 't', 'r', 'b', 'l'];
        
        handles.forEach(position => {
            const handle = document.createElement('div');
            handle.className = `selection-handle selection-handle-${position}`;
            handle.style.position = 'absolute';
            handle.style.width = '6px';
            handle.style.height = '6px';
            handle.style.background = '#fff';
            handle.style.border = '1px solid #000';
            handle.style.pointerEvents = 'auto';
            handle.style.cursor = this.getHandleCursor(position);
            
            // Position the handle
            this.positionHandle(handle, position);
            
            // Add event listeners
            this.setupHandleEvents(handle, position);
            
            this.selection.appendChild(handle);
        });
    }
    
    getHandleCursor(position) {
        const cursors = {
            'tl': 'nw-resize',
            'tr': 'ne-resize', 
            'bl': 'sw-resize',
            'br': 'se-resize',
            't': 'n-resize',
            'r': 'e-resize',
            'b': 's-resize',
            'l': 'w-resize'
        };
        return cursors[position] || 'default';
    }
    
    positionHandle(handle, position) {
        const positions = {
            'tl': { top: '-3px', left: '-3px' },
            'tr': { top: '-3px', right: '-3px' },
            'bl': { bottom: '-3px', left: '-3px' },
            'br': { bottom: '-3px', right: '-3px' },
            't': { top: '-3px', left: '50%', transform: 'translateX(-50%)' },
            'r': { right: '-3px', top: '50%', transform: 'translateY(-50%)' },
            'b': { bottom: '-3px', left: '50%', transform: 'translateX(-50%)' },
            'l': { left: '-3px', top: '50%', transform: 'translateY(-50%)' }
        };
        
        const pos = positions[position];
        Object.keys(pos).forEach(key => {
            handle.style[key] = pos[key];
        });
    }
    
    setupHandleEvents(handle, position) {
        let resizing = false;
        let startBounds = null;
        let startMouse = null;
        let isContentResize = false;
        let originalContent = null;
        
        handle.addEventListener('mousedown', (e) => {
            e.stopPropagation();
            e.preventDefault();
            
            resizing = true;
            isContentResize = e.ctrlKey || e.metaKey; // Cmd/Ctrl for content resize
            startBounds = { ...this.selectionBounds };
            
            // Store original content for scaling
            if (isContentResize && this.selectedContent) {
                originalContent = this.cloneCanvas(this.selectedContent);
            }
            
            const rect = this.app.canvas.getBoundingClientRect();
            const zoom = this.app.zoom || 1;
            startMouse = {
                x: (e.clientX - rect.left) / zoom,
                y: (e.clientY - rect.top) / zoom
            };
            
            document.addEventListener('mousemove', handleMove);
            document.addEventListener('mouseup', handleUp);
        });
        
        const handleMove = (e) => {
            if (!resizing) return;
            
            const rect = this.app.canvas.getBoundingClientRect();
            const zoom = this.app.zoom || 1;
            const currentMouse = {
                x: (e.clientX - rect.left) / zoom,
                y: (e.clientY - rect.top) / zoom
            };
            
            const deltaX = currentMouse.x - startMouse.x;
            const deltaY = currentMouse.y - startMouse.y;
            
            if (isContentResize) {
                this.resizeSelectionWithContent(position, startBounds, deltaX, deltaY, originalContent);
            } else {
                this.resizeSelection(position, startBounds, deltaX, deltaY);
            }
        };
        
        const handleUp = () => {
            resizing = false;
            document.removeEventListener('mousemove', handleMove);
            document.removeEventListener('mouseup', handleUp);
            
            // Re-extract content after resize (only if not content resize)
            if (!isContentResize) {
                this.extractSelectedContent();
            }
        };
    }
    
    resizeSelection(position, startBounds, deltaX, deltaY) {
        const newBounds = { ...startBounds };
        
        switch (position) {
            case 'tl':
                newBounds.x = startBounds.x + deltaX;
                newBounds.y = startBounds.y + deltaY;
                newBounds.width = startBounds.width - deltaX;
                newBounds.height = startBounds.height - deltaY;
                break;
            case 'tr':
                newBounds.y = startBounds.y + deltaY;
                newBounds.width = startBounds.width + deltaX;
                newBounds.height = startBounds.height - deltaY;
                break;
            case 'bl':
                newBounds.x = startBounds.x + deltaX;
                newBounds.width = startBounds.width - deltaX;
                newBounds.height = startBounds.height + deltaY;
                break;
            case 'br':
                newBounds.width = startBounds.width + deltaX;
                newBounds.height = startBounds.height + deltaY;
                break;
            case 't':
                newBounds.y = startBounds.y + deltaY;
                newBounds.height = startBounds.height - deltaY;
                break;
            case 'r':
                newBounds.width = startBounds.width + deltaX;
                break;
            case 'b':
                newBounds.height = startBounds.height + deltaY;
                break;
            case 'l':
                newBounds.x = startBounds.x + deltaX;
                newBounds.width = startBounds.width - deltaX;
                break;
        }
        
        // Enforce minimum size
        if (newBounds.width < 10) {
            if (position.includes('l')) {
                newBounds.x = startBounds.x + startBounds.width - 10;
            }
            newBounds.width = 10;
        }
        if (newBounds.height < 10) {
            if (position.includes('t')) {
                newBounds.y = startBounds.y + startBounds.height - 10;
            }
            newBounds.height = 10;
        }
        
        this.selectionBounds = newBounds;
        this.updateSelectionVisual();
        
        // Update content position if it was moved
        if (this.contentPosition) {
            this.contentPosition.x = newBounds.x;
            this.contentPosition.y = newBounds.y;
            this.drawMovingContent();
        }
    }
    
    resizeSelectionWithContent(position, startBounds, deltaX, deltaY, originalContent) {
        const newBounds = { ...startBounds };
        
        // Calculate new bounds (same logic as resizeSelection)
        switch (position) {
            case 'tl':
                newBounds.x = startBounds.x + deltaX;
                newBounds.y = startBounds.y + deltaY;
                newBounds.width = startBounds.width - deltaX;
                newBounds.height = startBounds.height - deltaY;
                break;
            case 'tr':
                newBounds.y = startBounds.y + deltaY;
                newBounds.width = startBounds.width + deltaX;
                newBounds.height = startBounds.height - deltaY;
                break;
            case 'bl':
                newBounds.x = startBounds.x + deltaX;
                newBounds.width = startBounds.width - deltaX;
                newBounds.height = startBounds.height + deltaY;
                break;
            case 'br':
                newBounds.width = startBounds.width + deltaX;
                newBounds.height = startBounds.height + deltaY;
                break;
            case 't':
                newBounds.y = startBounds.y + deltaY;
                newBounds.height = startBounds.height - deltaY;
                break;
            case 'r':
                newBounds.width = startBounds.width + deltaX;
                break;
            case 'b':
                newBounds.height = startBounds.height + deltaY;
                break;
            case 'l':
                newBounds.x = startBounds.x + deltaX;
                newBounds.width = startBounds.width - deltaX;
                break;
        }
        
        // Enforce minimum size
        if (newBounds.width < 10) {
            if (position.includes('l')) {
                newBounds.x = startBounds.x + startBounds.width - 10;
            }
            newBounds.width = 10;
        }
        if (newBounds.height < 10) {
            if (position.includes('t')) {
                newBounds.y = startBounds.y + startBounds.height - 10;
            }
            newBounds.height = 10;
        }
        
        // Update selection bounds
        this.selectionBounds = newBounds;
        this.updateSelectionVisual();
        
        // Scale the original content to fit new bounds
        if (originalContent) {
            this.scaleContentToNewBounds(originalContent, startBounds, newBounds);
        }
        
        // Update content position
        if (this.contentPosition) {
            this.contentPosition.x = newBounds.x;
            this.contentPosition.y = newBounds.y;
            this.drawMovingContent();
        }
    }
    
    scaleContentToNewBounds(originalContent, oldBounds, newBounds) {
        // Create a new canvas with the new size
        const scaledCanvas = document.createElement('canvas');
        scaledCanvas.width = newBounds.width;
        scaledCanvas.height = newBounds.height;
        const ctx = scaledCanvas.getContext('2d');
        
        // Scale the original content to fit the new bounds
        ctx.drawImage(
            originalContent,
            0, 0, oldBounds.width, oldBounds.height,
            0, 0, newBounds.width, newBounds.height
        );
        
        this.selectedContent = scaledCanvas;
    }
    
    cloneCanvas(originalCanvas) {
        const clonedCanvas = document.createElement('canvas');
        clonedCanvas.width = originalCanvas.width;
        clonedCanvas.height = originalCanvas.height;
        const ctx = clonedCanvas.getContext('2d');
        ctx.drawImage(originalCanvas, 0, 0);
        return clonedCanvas;
    }
    
    extractSelectedContent() {
        const layer = this.app.layers[this.app.currentLayerIndex];
        if (!layer) return;
        
        
        // Store original position for restoration
        this.originalSelectionBounds = {
            x: this.selectionBounds.x,
            y: this.selectionBounds.y,
            width: this.selectionBounds.width,
            height: this.selectionBounds.height
        };
        
        const canvas = document.createElement('canvas');
        canvas.width = this.selectionBounds.width;
        canvas.height = this.selectionBounds.height;
        const ctx = canvas.getContext('2d');
        
        // Selection bounds are in canvas coordinates
        // We need to map them to layer's source canvas coordinates
        const canvasX = this.selectionBounds.x;
        const canvasY = this.selectionBounds.y;
        
        // Calculate where the selection intersects with the layer
        // Layer is rendered at (layer.x, layer.y) with size (layer.width * scale.x, layer.height * scale.y)
        const renderedLayerWidth = layer.width * layer.scale.x;
        const renderedLayerHeight = layer.height * layer.scale.y;
        
        // Check if selection intersects with layer
        if (canvasX >= layer.x + renderedLayerWidth || 
            canvasY >= layer.y + renderedLayerHeight ||
            canvasX + this.selectionBounds.width <= layer.x ||
            canvasY + this.selectionBounds.height <= layer.y) {
            // Selection doesn't intersect with layer
            this.selectedContent = canvas; // Empty canvas
            this.hasBeenMoved = false;
            this.contentPosition = {
                x: this.selectionBounds.x,
                y: this.selectionBounds.y
            };
            return;
        }
        
        // Calculate the intersection area in canvas coordinates
        const intersectX = Math.max(canvasX, layer.x);
        const intersectY = Math.max(canvasY, layer.y);
        const intersectRight = Math.min(canvasX + this.selectionBounds.width, layer.x + renderedLayerWidth);
        const intersectBottom = Math.min(canvasY + this.selectionBounds.height, layer.y + renderedLayerHeight);
        const intersectWidth = intersectRight - intersectX;
        const intersectHeight = intersectBottom - intersectY;
        
        // Convert intersection to layer's source canvas coordinates
        // For imported images: layer.canvas.width == layer.width (before scaling)
        // The layer is rendered at (layer.x, layer.y) with size (layer.width * layer.scale.x)
        // So we just need to account for the scale, not a size difference
        const sourceX = (intersectX - layer.x) / layer.scale.x;
        const sourceY = (intersectY - layer.y) / layer.scale.y;
        const sourceWidth = intersectWidth / layer.scale.x;
        const sourceHeight = intersectHeight / layer.scale.y;
        
        
        // Draw the intersection area to the selection canvas
        // Position it within the selection based on the intersection offset
        const destX = intersectX - canvasX;
        const destY = intersectY - canvasY;
        
        ctx.drawImage(
            layer.canvas,
            sourceX, sourceY, sourceWidth, sourceHeight,
            destX, destY, intersectWidth, intersectHeight
        );
        
        this.selectedContent = canvas;
        this.hasBeenMoved = false;
        
        // Initialize content position to selection bounds
        this.contentPosition = {
            x: this.selectionBounds.x,
            y: this.selectionBounds.y
        };
    }
    
    drawMovingContent() {
        if (!this.selectedContent) return;
        
        // Redraw the canvas
        this.app.renderCanvas();
        
        // Draw the moving content at the content position (canvas coordinates)
        const drawPos = this.contentPosition || this.selectionBounds;
        
        
        const ctx = this.app.ctx;
        ctx.drawImage(
            this.selectedContent,
            drawPos.x, drawPos.y
        );
    }
    
    applyMovedContent() {
        if (!this.selectedContent) return;
        
        // Just stop the movement, keep selection active
        // Content is already being drawn by drawMovingContent()
        // User can press Enter to permanently apply or Escape to cancel
        this.movingSelection = false;
    }
    
    commitSelection() {
        if (!this.selectedContent) return;
        
        const layer = this.app.layers[this.app.currentLayerIndex];
        if (!layer) return;
        
        // Content position is in canvas coordinates
        const finalCanvasX = this.contentPosition.x;
        const finalCanvasY = this.contentPosition.y;
        const contentWidth = this.selectedContent.width;
        const contentHeight = this.selectedContent.height;
        
        // Calculate where the content will be placed on the layer
        const renderedLayerWidth = layer.width * layer.scale.x;
        const renderedLayerHeight = layer.height * layer.scale.y;
        
        // Calculate the intersection of content with layer bounds
        const intersectX = Math.max(finalCanvasX, layer.x);
        const intersectY = Math.max(finalCanvasY, layer.y);
        const intersectRight = Math.min(finalCanvasX + contentWidth, layer.x + renderedLayerWidth);
        const intersectBottom = Math.min(finalCanvasY + contentHeight, layer.y + renderedLayerHeight);
        
        // Check if there's any intersection
        if (intersectX >= intersectRight || intersectY >= intersectBottom) {
            // Content is completely outside layer bounds
            this.clearSelection();
            return;
        }
        
        const intersectWidth = intersectRight - intersectX;
        const intersectHeight = intersectBottom - intersectY;
        
        // Calculate source area from selected content
        const sourceX = intersectX - finalCanvasX;
        const sourceY = intersectY - finalCanvasY;
        
        // Calculate destination on layer canvas
        // Convert from rendered coordinates to layer canvas coordinates
        const destX = (intersectX - layer.x) / layer.scale.x;
        const destY = (intersectY - layer.y) / layer.scale.y;
        const destWidth = intersectWidth / layer.scale.x;
        const destHeight = intersectHeight / layer.scale.y;
        
        // Draw the content back to the layer at final position
        const layerCtx = layer.canvas.getContext('2d');
        layerCtx.drawImage(
            this.selectedContent,
            sourceX, sourceY, intersectWidth, intersectHeight,
            destX, destY, destWidth, destHeight
        );
        
        // Save history and update
        this.app.saveHistory();
        this.app.renderCanvas();
        
        // Clear selection
        this.clearSelection();
    }
    
    clearOriginalArea() {
        const layer = this.app.layers[this.app.currentLayerIndex];
        if (!layer) return;
        
        // Original selection bounds are in canvas coordinates
        const canvasX = this.originalSelectionBounds.x;
        const canvasY = this.originalSelectionBounds.y;
        const canvasWidth = this.originalSelectionBounds.width;
        const canvasHeight = this.originalSelectionBounds.height;
        
        // Calculate where the selection intersects with the layer
        const renderedLayerWidth = layer.width * layer.scale.x;
        const renderedLayerHeight = layer.height * layer.scale.y;
        
        // Check if selection intersects with layer
        if (canvasX >= layer.x + renderedLayerWidth || 
            canvasY >= layer.y + renderedLayerHeight ||
            canvasX + canvasWidth <= layer.x ||
            canvasY + canvasHeight <= layer.y) {
            return; // No intersection
        }
        
        // Calculate the intersection area in canvas coordinates
        const intersectX = Math.max(canvasX, layer.x);
        const intersectY = Math.max(canvasY, layer.y);
        const intersectRight = Math.min(canvasX + canvasWidth, layer.x + renderedLayerWidth);
        const intersectBottom = Math.min(canvasY + canvasHeight, layer.y + renderedLayerHeight);
        const intersectWidth = intersectRight - intersectX;
        const intersectHeight = intersectBottom - intersectY;
        
        // Convert intersection to layer's source canvas coordinates
        // For imported images: layer.canvas.width == layer.width (before scaling)
        // The layer is rendered at (layer.x, layer.y) with size (layer.width * layer.scale.x)
        // So we just need to account for the scale, not a size difference
        const sourceX = (intersectX - layer.x) / layer.scale.x;
        const sourceY = (intersectY - layer.y) / layer.scale.y;
        const sourceWidth = intersectWidth / layer.scale.x;
        const sourceHeight = intersectHeight / layer.scale.y;
        
        const layerCtx = layer.canvas.getContext('2d');
        layerCtx.clearRect(
            sourceX, sourceY,
            sourceWidth, sourceHeight
        );
        
        this.app.renderCanvas();
    }
    
    updateSelectionVisual() {
        if (!this.selection || !this.selectionBounds) return;
        
        // Don't update if selectionBounds haven't been properly initialized
        if (typeof this.selectionBounds.x !== 'number' || isNaN(this.selectionBounds.x)) return;
        
        // Convert canvas coordinates to wrapper coordinates for visual positioning
        const wrapperRect = document.getElementById('canvasWrapper').getBoundingClientRect();
        const canvasRect = this.app.canvas.getBoundingClientRect();
        const offsetX = canvasRect.left - wrapperRect.left;
        const offsetY = canvasRect.top - wrapperRect.top;
        const zoom = this.app.zoom || 1;
        
        // Update the selection rectangle position (relative to canvas wrapper) considering zoom
        this.selection.style.left = (this.selectionBounds.x * zoom + offsetX) + 'px';
        this.selection.style.top = (this.selectionBounds.y * zoom + offsetY) + 'px';
        this.selection.style.width = (this.selectionBounds.width * zoom) + 'px';
        this.selection.style.height = (this.selectionBounds.height * zoom) + 'px';
        
        // Update handles if they exist
        this.updateHandlesPosition();
    }
    
    updateHandlesPosition() {
        if (!this.selection) return;
        
        const handles = this.selection.querySelectorAll('.selection-handle');
        handles.forEach(handle => {
            const position = handle.className.split('-').pop();
            this.positionHandle(handle, position);
        });
    }
    
    clearSelection() {
        if (this.selection) {
            this.selection.remove();
            this.selection = null;
        }
        this.clearSelectionState();
    }
    
    clearSelectionState() {
        this.selectionBounds = null;
        this.originalSelectionBounds = null;
        this.selectedContent = null;
        this.hasBeenMoved = false;
        this.contentPosition = null;
        this.isContentMove = false;
        this.movingSelection = false;
    }
    
    moveSelectionByKeyboard(deltaX, deltaY, moveContent = false) {
        if (!this.selectionBounds || !this.selectedContent) return;
        
        if (moveContent) {
            // Cmd/Ctrl + arrows: Move CONTENT and selection rectangle together (PS 3.0 behavior)
            this.contentPosition.x += deltaX;
            this.contentPosition.y += deltaY;
            
            // Clear original area only on first move
            if (!this.hasBeenMoved) {
                this.clearOriginalArea();
                this.hasBeenMoved = true;
            }
            
            // Move the selection rectangle to follow the content
            this.selectionBounds.x = this.contentPosition.x;
            this.selectionBounds.y = this.contentPosition.y;
            
            this.updateSelectionVisual();
            
            // Redraw with moved content
            this.drawMovingContent();
        } else {
            // Normal arrows: Move SELECTION RECTANGLE ONLY (not content)
            this.selectionBounds.x += deltaX;
            this.selectionBounds.y += deltaY;
            
            // Update visual selection rectangle
            this.updateSelectionVisual();
            
            // Don't re-extract content, keep the original selected content
            // Just redraw to maintain visual consistency
            this.app.renderCanvas();
        }
    }
    
    cancelSelection() {
        if (!this.selectedContent || !this.originalSelectionBounds) return;
        
        // Restore the original content to its original position
        const layer = this.app.layers[this.app.currentLayerIndex];
        if (layer && this.hasBeenMoved) {
            const layerCtx = layer.canvas.getContext('2d');
            
            // Restore to original position
            layerCtx.drawImage(
                this.selectedContent,
                this.originalSelectionBounds.x - layer.x, 
                this.originalSelectionBounds.y - layer.y
            );
        }
        
        this.app.renderCanvas();
        this.clearSelection();
    }

    setupHandTool() {
        const canvas = this.app.canvas;
        const container = document.getElementById('canvasWrapper');
        let panning = false;
        let panStartX, panStartY;
        let containerStartX, containerStartY;

        canvas.addEventListener('mousedown', (e) => {
            if (this.app.currentTool !== 'hand') return;

            panning = true;
            panStartX = e.clientX;
            panStartY = e.clientY;
            containerStartX = container.scrollLeft;
            containerStartY = container.scrollTop;
            canvas.style.cursor = 'grabbing';
        });

        document.addEventListener('mousemove', (e) => {
            if (!panning) return;

            const deltaX = panStartX - e.clientX;
            const deltaY = panStartY - e.clientY;

            container.scrollLeft = containerStartX + deltaX;
            container.scrollTop = containerStartY + deltaY;
        });

        document.addEventListener('mouseup', () => {
            if (panning) {
                panning = false;
                canvas.style.cursor = 'grab';
            }
        });
    }

    resizeCanvas(newWidth, newHeight, anchor = 'center') {
        const oldCanvas = document.createElement('canvas');
        oldCanvas.width = this.app.canvas.width;
        oldCanvas.height = this.app.canvas.height;
        oldCanvas.getContext('2d').drawImage(this.app.canvas, 0, 0);

        this.app.canvas.width = newWidth;
        this.app.canvas.height = newHeight;

        let offsetX = 0;
        let offsetY = 0;

        switch (anchor) {
            case 'top-left':
                offsetX = 0;
                offsetY = 0;
                break;
            case 'top':
                offsetX = (newWidth - oldCanvas.width) / 2;
                offsetY = 0;
                break;
            case 'top-right':
                offsetX = newWidth - oldCanvas.width;
                offsetY = 0;
                break;
            case 'left':
                offsetX = 0;
                offsetY = (newHeight - oldCanvas.height) / 2;
                break;
            case 'center':
                offsetX = (newWidth - oldCanvas.width) / 2;
                offsetY = (newHeight - oldCanvas.height) / 2;
                break;
            case 'right':
                offsetX = newWidth - oldCanvas.width;
                offsetY = (newHeight - oldCanvas.height) / 2;
                break;
            case 'bottom-left':
                offsetX = 0;
                offsetY = newHeight - oldCanvas.height;
                break;
            case 'bottom':
                offsetX = (newWidth - oldCanvas.width) / 2;
                offsetY = newHeight - oldCanvas.height;
                break;
            case 'bottom-right':
                offsetX = newWidth - oldCanvas.width;
                offsetY = newHeight - oldCanvas.height;
                break;
        }

        this.app.layers.forEach(layer => {
            const newLayerCanvas = document.createElement('canvas');
            newLayerCanvas.width = newWidth;
            newLayerCanvas.height = newHeight;
            const ctx = newLayerCanvas.getContext('2d');

            ctx.drawImage(layer.canvas, layer.x + offsetX, layer.y + offsetY);

            layer.canvas = newLayerCanvas;
            layer.x += offsetX;
            layer.y += offsetY;
            layer.width = newLayerCanvas.width;
            layer.height = newLayerCanvas.height;
        });

        this.app.saveHistory();
        this.app.renderCanvas();

        document.getElementById('canvasWidth').textContent = newWidth;
        document.getElementById('canvasHeight').textContent = newHeight;
    }

    showResizeDialog() {
        const currentWidth = this.app.canvas.width;
        const currentHeight = this.app.canvas.height;

        const width = prompt(`Enter new width (current: ${currentWidth}):`, currentWidth);
        if (!width) return;

        const height = prompt(`Enter new height (current: ${currentHeight}):`, currentHeight);
        if (!height) return;

        const anchor = prompt('Anchor position (top-left, center, bottom-right, etc.):', 'center');

        this.resizeCanvas(parseInt(width), parseInt(height), anchor);
    }
}

if (typeof app !== 'undefined') {
    app.toolsManager = new ToolsManager(app);
}