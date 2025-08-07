class ToolsManager {
    constructor(app) {
        this.app = app;
        this.cropArea = null;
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
        this.setupZoomTool();
        this.setupHandTool();
    }

    setupMoveTool() {
        const canvas = this.app.canvas;

        canvas.addEventListener('mousedown', (e) => {
            if (this.app.currentTool !== 'move') return;

            const rect = canvas.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;

            const layer = this.app.layers[this.app.currentLayerIndex];
            if (!layer || layer.locked) return;

            this.movingLayer = true;
            this.moveStartX = x - layer.x;
            this.moveStartY = y - layer.y;

            canvas.style.cursor = 'grabbing';
        });

        canvas.addEventListener('mousemove', (e) => {
            if (!this.movingLayer || this.app.currentTool !== 'move') return;

            const rect = canvas.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;

            const layer = this.app.layers[this.app.currentLayerIndex];
            if (!layer) return;

            layer.x = x - this.moveStartX;
            layer.y = y - this.moveStartY;

            this.app.renderCanvas();

            if (this.app.transform) {
                this.app.updateTransformHandles();
            }
        });

        canvas.addEventListener('mouseup', () => {
            if (this.movingLayer) {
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

            const rect = canvas.getBoundingClientRect();
            cropStartX = e.clientX - rect.left;
            cropStartY = e.clientY - rect.top;
            cropping = true;

            if (this.cropArea) {
                this.cropArea.remove();
            }

            this.cropArea = document.createElement('div');
            this.cropArea.style.position = 'absolute';
            this.cropArea.style.border = '2px dashed #4a90d9';
            this.cropArea.style.background = 'rgba(74, 144, 217, 0.1)';
            this.cropArea.style.pointerEvents = 'none';
            document.getElementById('canvasWrapper').appendChild(this.cropArea);
        });

        canvas.addEventListener('mousemove', (e) => {
            if (!cropping || this.app.currentTool !== 'crop') return;

            const rect = canvas.getBoundingClientRect();
            const currentX = e.clientX - rect.left;
            const currentY = e.clientY - rect.top;

            const x = Math.min(cropStartX, currentX);
            const y = Math.min(cropStartY, currentY);
            const width = Math.abs(currentX - cropStartX);
            const height = Math.abs(currentY - cropStartY);

            this.cropArea.style.left = x + 'px';
            this.cropArea.style.top = y + 'px';
            this.cropArea.style.width = width + 'px';
            this.cropArea.style.height = height + 'px';
        });

        canvas.addEventListener('mouseup', (e) => {
            if (!cropping || this.app.currentTool !== 'crop') return;

            cropping = false;

            const rect = canvas.getBoundingClientRect();
            const currentX = e.clientX - rect.left;
            const currentY = e.clientY - rect.top;

            const x = Math.min(cropStartX, currentX);
            const y = Math.min(cropStartY, currentY);
            const width = Math.abs(currentX - cropStartX);
            const height = Math.abs(currentY - cropStartY);

            if (width > 10 && height > 10) {
                this.applyCrop(x, y, width, height);
            }

            if (this.cropArea) {
                this.cropArea.remove();
                this.cropArea = null;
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

    setupSelectionTool() {
        const canvas = this.app.canvas;
        let selectStartX, selectStartY;
        let selecting = false;
        let finalSelectionBounds = null;

        canvas.addEventListener('mousedown', (e) => {
            if (this.app.currentTool !== 'select') return;

            // Get coordinates relative to canvas wrapper, not canvas
            const wrapperRect = document.getElementById('canvasWrapper').getBoundingClientRect();
            selectStartX = e.clientX - wrapperRect.left;
            selectStartY = e.clientY - wrapperRect.top;
            selecting = true;

            if (this.selection) {
                this.selection.remove();
            }

            this.selection = document.createElement('div');
            this.selection.style.position = 'absolute';
            this.selection.style.border = '1px dashed #000';
            this.selection.style.pointerEvents = 'none';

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

            // Get coordinates relative to canvas wrapper, not canvas
            const wrapperRect = document.getElementById('canvasWrapper').getBoundingClientRect();
            const currentX = e.clientX - wrapperRect.left;
            const currentY = e.clientY - wrapperRect.top;

            const x = Math.min(selectStartX, currentX);
            const y = Math.min(selectStartY, currentY);
            const width = Math.abs(currentX - selectStartX);
            const height = Math.abs(currentY - selectStartY);


            this.selection.style.left = x + 'px';
            this.selection.style.top = y + 'px';
            this.selection.style.width = width + 'px';
            this.selection.style.height = height + 'px';
            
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
        
        console.log('FINAL BOUNDS FROM MOUSE:', bounds);
        
        // Use the bounds passed directly from mouse event
        this.selectionBounds = {
            x: bounds.x,
            y: bounds.y,
            width: bounds.width,
            height: bounds.height
        };
        
        // Extract selected content from current layer
        this.extractSelectedContent();
        
        // Setup mouse events for moving selection
        const canvas = this.app.canvas;
        
        const mouseDownHandler = (e) => {
            if (this.app.currentTool !== 'select') return;
            
            const rect = canvas.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            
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
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            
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
                this.updateSelectionVisual();
                
                // Redraw canvas with moved content
                this.drawMovingContent();
            } else {
                // Normal drag: Move SELECTION RECTANGLE
                const newX = x - this.selectionMoveStartX;
                const newY = y - this.selectionMoveStartY;
                const deltaX = newX - this.selectionBounds.x;
                const deltaY = newY - this.selectionBounds.y;
                
                this.selectionBounds.x = newX;
                this.selectionBounds.y = newY;
                
                // Update visual selection rectangle
                this.updateSelectionVisual();
                
                // If content was moved, move it along with the selection
                if (this.contentPosition) {
                    this.contentPosition.x += deltaX;
                    this.contentPosition.y += deltaY;
                    this.drawMovingContent();
                }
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
        
        
        console.log('EXTRACTING with bounds:', this.selectionBounds);
        console.log('From layer size:', {w: layer.canvas.width, h: layer.canvas.height});
        
        // Get the actual canvas and wrapper positions to verify alignment
        const canvasRect = this.app.canvas.getBoundingClientRect();
        const wrapperRect = document.getElementById('canvasWrapper').getBoundingClientRect();
        
        console.log('Canvas rect:', canvasRect);
        console.log('Wrapper rect:', wrapperRect);
        console.log('Offset between wrapper and canvas:', {
            x: canvasRect.left - wrapperRect.left,
            y: canvasRect.top - wrapperRect.top
        });
        
        // Adjust coordinates from wrapper space to canvas space
        const offsetX = canvasRect.left - wrapperRect.left;
        const offsetY = canvasRect.top - wrapperRect.top;
        
        const canvasX = this.selectionBounds.x - offsetX;
        const canvasY = this.selectionBounds.y - offsetY;
        
        console.log('Adjusted coordinates for extraction:', {canvasX, canvasY});
        
        ctx.drawImage(
            layer.canvas,
            canvasX, canvasY,
            this.selectionBounds.width, this.selectionBounds.height,
            0, 0,
            this.selectionBounds.width, this.selectionBounds.height
        );
        
        this.selectedContent = canvas;
        this.hasBeenMoved = false; // Track if selection has actually been moved
        
        // Don't clear immediately - wait for user to actually move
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
        
        // Draw the moving content directly at the content position
        const drawPos = this.contentPosition || this.selectionBounds;
        
        console.log('DRAWING CONTENT AT:', drawPos);
        console.log('Selected content size:', {w: this.selectedContent.width, h: this.selectedContent.height});
        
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
        
        // Adjust coordinates from wrapper space to canvas space
        const canvasRect = this.app.canvas.getBoundingClientRect();
        const wrapperRect = document.getElementById('canvasWrapper').getBoundingClientRect();
        const offsetX = canvasRect.left - wrapperRect.left;
        const offsetY = canvasRect.top - wrapperRect.top;
        
        const finalCanvasX = this.contentPosition.x - offsetX;
        const finalCanvasY = this.contentPosition.y - offsetY;
        
        console.log('Final commit coordinates:', {finalCanvasX, finalCanvasY});
        
        // Draw the content back to the layer at final position
        const layerCtx = layer.canvas.getContext('2d');
        layerCtx.drawImage(
            this.selectedContent,
            finalCanvasX, 
            finalCanvasY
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
        
        // Clear the selected area from the original layer
        console.log('CLEARING AREA:', this.originalSelectionBounds);
        
        // Adjust coordinates from wrapper space to canvas space
        const canvasRect = this.app.canvas.getBoundingClientRect();
        const wrapperRect = document.getElementById('canvasWrapper').getBoundingClientRect();
        const offsetX = canvasRect.left - wrapperRect.left;
        const offsetY = canvasRect.top - wrapperRect.top;
        
        const canvasX = this.originalSelectionBounds.x - offsetX;
        const canvasY = this.originalSelectionBounds.y - offsetY;
        
        console.log('Adjusted clear coordinates:', {canvasX, canvasY});
        
        const layerCtx = layer.canvas.getContext('2d');
        layerCtx.clearRect(
            canvasX, canvasY,
            this.originalSelectionBounds.width, this.originalSelectionBounds.height
        );
        
        this.app.renderCanvas();
    }
    
    updateSelectionVisual() {
        if (!this.selection || !this.selectionBounds) return;
        
        // Don't update if selectionBounds haven't been properly initialized
        if (typeof this.selectionBounds.x !== 'number' || isNaN(this.selectionBounds.x)) return;
        
        // Update the selection rectangle position (relative to canvas wrapper)
        this.selection.style.left = this.selectionBounds.x + 'px';
        this.selection.style.top = this.selectionBounds.y + 'px';
        this.selection.style.width = this.selectionBounds.width + 'px';
        this.selection.style.height = this.selectionBounds.height + 'px';
    }
    
    clearSelection() {
        if (this.selection) {
            this.selection.remove();
            this.selection = null;
        }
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
            console.log('=== KEYBOARD MOVE CONTENT ===');
            console.log('Before move - contentPosition:', this.contentPosition);
            console.log('Delta:', {deltaX, deltaY});
            
            this.contentPosition.x += deltaX;
            this.contentPosition.y += deltaY;
            
            console.log('After move - contentPosition:', this.contentPosition);
            
            // Clear original area only on first move
            if (!this.hasBeenMoved) {
                console.log('First move - clearing original area');
                this.clearOriginalArea();
                this.hasBeenMoved = true;
            }
            
            // Move the selection rectangle to follow the content
            this.selectionBounds.x = this.contentPosition.x;
            this.selectionBounds.y = this.contentPosition.y;
            console.log('Updated selectionBounds:', this.selectionBounds);
            
            this.updateSelectionVisual();
            
            // Redraw with moved content
            this.drawMovingContent();
        } else {
            // Normal arrows: Move SELECTION RECTANGLE (PS 3.0 behavior)
            this.selectionBounds.x += deltaX;
            this.selectionBounds.y += deltaY;
            
            // Also move original bounds for restoration
            if (this.originalSelectionBounds) {
                this.originalSelectionBounds.x += deltaX;
                this.originalSelectionBounds.y += deltaY;
            }
            
            // Update visual selection rectangle
            this.updateSelectionVisual();
            
            // If content was moved, move it along with the selection
            if (this.contentPosition) {
                this.contentPosition.x += deltaX;
                this.contentPosition.y += deltaY;
                this.drawMovingContent();
            }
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

    setupZoomTool() {
        const canvas = this.app.canvas;

        canvas.addEventListener('click', (e) => {
            if (this.app.currentTool !== 'zoom') return;

            const zoomIn = !e.altKey;
            const zoomFactor = zoomIn ? 1.25 : 0.8;

            this.app.zoom *= zoomFactor;
            this.app.zoom = Math.max(0.1, Math.min(10, this.app.zoom));

            canvas.style.transform = `scale(${this.app.zoom})`;
            document.getElementById('zoomLevel').textContent = Math.round(this.app.zoom * 100) + '%';
        });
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