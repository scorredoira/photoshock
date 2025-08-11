class TransformManager {
    constructor(app) {
        this.app = app;
        this.isTransforming = false;
        this.transformMode = null;
        this.transformStart = {};
        this.setupTransformHandles();
    }
    
    setupTransformHandles() {
        const handles = document.querySelectorAll('.handle, .rotate-handle');
        
        handles.forEach(handle => {
            handle.addEventListener('mousedown', (e) => {
                e.stopPropagation();
                this.startTransform(e, handle.dataset.handle);
            });
        });
        
        document.addEventListener('mousemove', (e) => {
            if (this.isTransforming) {
                this.updateTransform(e);
            }
        });
        
        document.addEventListener('mouseup', () => {
            if (this.isTransforming) {
                this.endTransform();
            }
        });
        
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.app.transform) {
                this.app.cancelTransform();
            } else if (e.key === 'Enter' && this.app.transform) {
                this.applyTransform();
            }
        });
    }
    
    startTransform(e, handleType) {
        const layer = this.app.layers[this.app.currentLayerIndex];
        if (!layer || layer.locked) return;
        
        this.isTransforming = true;
        this.transformMode = handleType;
        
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
        
        if (handleType === 'rotate') {
            const rect = this.app.canvas.getBoundingClientRect();
            const centerX = layer.x + (layer.width * layer.scale.x) / 2;
            const centerY = layer.y + (layer.height * layer.scale.y) / 2;
            
            this.transformStart.centerX = rect.left + centerX;
            this.transformStart.centerY = rect.top + centerY;
            
            const angle = Math.atan2(
                e.clientY - this.transformStart.centerY,
                e.clientX - this.transformStart.centerX
            );
            this.transformStart.startAngle = angle * 180 / Math.PI;
        }
    }
    
    updateTransform(e) {
        if (!this.isTransforming) return;
        
        const layer = this.app.layers[this.app.currentLayerIndex];
        if (!layer) return;
        
        const deltaX = e.clientX - this.transformStart.mouseX;
        const deltaY = e.clientY - this.transformStart.mouseY;
        
        switch(this.transformMode) {
            case 'tl':
                this.resizeFromCorner(layer, deltaX, deltaY, 'tl', e.shiftKey);
                break;
            case 'tr':
                this.resizeFromCorner(layer, deltaX, deltaY, 'tr', e.shiftKey);
                break;
            case 'bl':
                this.resizeFromCorner(layer, deltaX, deltaY, 'bl', e.shiftKey);
                break;
            case 'br':
                this.resizeFromCorner(layer, deltaX, deltaY, 'br', e.shiftKey);
                break;
            case 't':
                this.resizeFromEdge(layer, 0, deltaY, 'top');
                break;
            case 'r':
                this.resizeFromEdge(layer, deltaX, 0, 'right');
                break;
            case 'b':
                this.resizeFromEdge(layer, 0, deltaY, 'bottom');
                break;
            case 'l':
                this.resizeFromEdge(layer, deltaX, 0, 'left');
                break;
            case 'rotate':
                this.rotateLayer(layer, e);
                break;
        }
        
        this.app.renderCanvas();
        this.app.updateTransformHandles();
    }
    
    resizeFromCorner(layer, deltaX, deltaY, corner, maintainAspect) {
        let newWidth = this.transformStart.layerWidth;
        let newHeight = this.transformStart.layerHeight;
        let newX = this.transformStart.layerX;
        let newY = this.transformStart.layerY;
        
        switch(corner) {
            case 'tl':
                newWidth -= deltaX;
                newHeight -= deltaY;
                newX += deltaX;
                newY += deltaY;
                break;
            case 'tr':
                newWidth += deltaX;
                newHeight -= deltaY;
                newY += deltaY;
                break;
            case 'bl':
                newWidth -= deltaX;
                newHeight += deltaY;
                newX += deltaX;
                break;
            case 'br':
                newWidth += deltaX;
                newHeight += deltaY;
                break;
        }
        
        if (maintainAspect) {
            const aspectRatio = this.transformStart.layerWidth / this.transformStart.layerHeight;
            if (Math.abs(deltaX) > Math.abs(deltaY)) {
                newHeight = newWidth / aspectRatio;
            } else {
                newWidth = newHeight * aspectRatio;
            }
        }
        
        const scaleX = newWidth / this.transformStart.layerWidth;
        const scaleY = newHeight / this.transformStart.layerHeight;
        
        layer.scale.x = scaleX;
        layer.scale.y = scaleY;
        
        if (corner === 'tl' || corner === 'bl') {
            layer.x = this.transformStart.layerX + this.transformStart.layerWidth * (1 - scaleX);
        }
        if (corner === 'tl' || corner === 'tr') {
            layer.y = this.transformStart.layerY + this.transformStart.layerHeight * (1 - scaleY);
        }
    }
    
    resizeFromEdge(layer, deltaX, deltaY, edge) {
        let scaleX = this.transformStart.layerScaleX;
        let scaleY = this.transformStart.layerScaleY;
        
        switch(edge) {
            case 'top':
                scaleY = (this.transformStart.layerHeight - deltaY) / this.transformStart.layerHeight;
                layer.y = this.transformStart.layerY + deltaY;
                break;
            case 'bottom':
                scaleY = (this.transformStart.layerHeight + deltaY) / this.transformStart.layerHeight;
                break;
            case 'left':
                scaleX = (this.transformStart.layerWidth - deltaX) / this.transformStart.layerWidth;
                layer.x = this.transformStart.layerX + deltaX;
                break;
            case 'right':
                scaleX = (this.transformStart.layerWidth + deltaX) / this.transformStart.layerWidth;
                break;
        }
        
        layer.scale.x = scaleX;
        layer.scale.y = scaleY;
    }
    
    rotateLayer(layer, e) {
        const angle = Math.atan2(
            e.clientY - this.transformStart.centerY,
            e.clientX - this.transformStart.centerX
        );
        const degrees = angle * 180 / Math.PI;
        let rotation = degrees - this.transformStart.startAngle + this.transformStart.layerRotation;
        
        if (e.shiftKey) {
            rotation = Math.round(rotation / 15) * 15;
        }
        
        layer.rotation = rotation;
    }
    
    endTransform() {
        this.isTransforming = false;
        this.transformMode = null;
        this.app.saveHistory();
    }
    
    applyTransform() {
        if (this.app.transform) {
            this.app.transform = null;
            document.getElementById('transformHandles').classList.add('hidden');
            this.app.saveHistory();
        }
    }
    
    flipHorizontal() {
        const layer = this.app.layers[this.app.currentLayerIndex];
        if (!layer || layer.locked) return;
        
        const flippedCanvas = document.createElement('canvas');
        flippedCanvas.width = layer.canvas.width;
        flippedCanvas.height = layer.canvas.height;
        const ctx = flippedCanvas.getContext('2d');
        
        ctx.save();
        ctx.scale(-1, 1);
        ctx.drawImage(layer.canvas, -layer.canvas.width, 0);
        ctx.restore();
        
        layer.canvas = flippedCanvas;
        this.app.renderCanvas();
        this.app.saveHistory();
    }
    
    flipVertical() {
        const layer = this.app.layers[this.app.currentLayerIndex];
        if (!layer || layer.locked) return;
        
        const flippedCanvas = document.createElement('canvas');
        flippedCanvas.width = layer.canvas.width;
        flippedCanvas.height = layer.canvas.height;
        const ctx = flippedCanvas.getContext('2d');
        
        ctx.save();
        ctx.scale(1, -1);
        ctx.drawImage(layer.canvas, 0, -layer.canvas.height);
        ctx.restore();
        
        layer.canvas = flippedCanvas;
        this.app.renderCanvas();
        this.app.saveHistory();
    }
    
    rotate90CW() {
        const layer = this.app.layers[this.app.currentLayerIndex];
        if (!layer || layer.locked) return;
        
        const rotatedCanvas = document.createElement('canvas');
        rotatedCanvas.width = layer.canvas.height;
        rotatedCanvas.height = layer.canvas.width;
        const ctx = rotatedCanvas.getContext('2d');
        
        ctx.save();
        ctx.translate(rotatedCanvas.width / 2, rotatedCanvas.height / 2);
        ctx.rotate(Math.PI / 2);
        ctx.drawImage(layer.canvas, -layer.canvas.width / 2, -layer.canvas.height / 2);
        ctx.restore();
        
        layer.canvas = rotatedCanvas;
        const temp = layer.width;
        layer.width = layer.height;
        layer.height = temp;
        
        this.app.renderCanvas();
        this.app.saveHistory();
    }
    
    rotate90CCW() {
        const layer = this.app.layers[this.app.currentLayerIndex];
        if (!layer || layer.locked) return;
        
        const rotatedCanvas = document.createElement('canvas');
        rotatedCanvas.width = layer.canvas.height;
        rotatedCanvas.height = layer.canvas.width;
        const ctx = rotatedCanvas.getContext('2d');
        
        ctx.save();
        ctx.translate(rotatedCanvas.width / 2, rotatedCanvas.height / 2);
        ctx.rotate(-Math.PI / 2);
        ctx.drawImage(layer.canvas, -layer.canvas.width / 2, -layer.canvas.height / 2);
        ctx.restore();
        
        layer.canvas = rotatedCanvas;
        const temp = layer.width;
        layer.width = layer.height;
        layer.height = temp;
        
        this.app.renderCanvas();
        this.app.saveHistory();
    }
    
    showTransformDialog() {
        const layer = this.app.layers[this.app.currentLayerIndex];
        if (!layer || layer.locked) {
            alert('Please select an unlocked layer');
            return;
        }
        
        const scaleX = prompt('Scale X (%):', Math.round(layer.scale.x * 100));
        const scaleY = prompt('Scale Y (%):', Math.round(layer.scale.y * 100));
        const rotation = prompt('Rotation (degrees):', layer.rotation);
        
        if (scaleX) layer.scale.x = parseInt(scaleX) / 100;
        if (scaleY) layer.scale.y = parseInt(scaleY) / 100;
        if (rotation) layer.rotation = parseInt(rotation);
        
        this.app.renderCanvas();
        this.app.saveHistory();
    }
}

// TransformManager will be initialized by app.js after PhotoshopApp is created
if (typeof app !== 'undefined') {
    // Keep the event listeners but don't initialize manager here
    
    document.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey) {
            if (e.key === '[') {
                e.preventDefault();
                app.transformManager.rotate90CCW();
            } else if (e.key === ']') {
                e.preventDefault();
                app.transformManager.rotate90CW();
            }
        }
    });
}