class ToolsManager {
    constructor(app) {
        this.app = app;
        this.cropArea = null;
        this.selection = null;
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

        canvas.addEventListener('mousedown', (e) => {
            if (this.app.currentTool !== 'select') return;

            const rect = canvas.getBoundingClientRect();
            selectStartX = e.clientX - rect.left;
            selectStartY = e.clientY - rect.top;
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

            const rect = canvas.getBoundingClientRect();
            const currentX = e.clientX - rect.left;
            const currentY = e.clientY - rect.top;

            const x = Math.min(selectStartX, currentX);
            const y = Math.min(selectStartY, currentY);
            const width = Math.abs(currentX - selectStartX);
            const height = Math.abs(currentY - selectStartY);

            this.selection.style.left = x + 'px';
            this.selection.style.top = y + 'px';
            this.selection.style.width = width + 'px';
            this.selection.style.height = height + 'px';
        });

        canvas.addEventListener('mouseup', () => {
            if (selecting && this.app.currentTool === 'select') {
                selecting = false;
            }
        });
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