class LayerManager {
    constructor(app) {
        this.app = app;
        this.setupLayerContextMenu();
    }
    
    setupLayerContextMenu() {
        const contextMenu = document.getElementById('contextMenu');
        
        document.getElementById('layersList').addEventListener('contextmenu', (e) => {
            e.preventDefault();
            
            const layerItem = e.target.closest('.layer-item');
            if (!layerItem) return;
            
            contextMenu.style.left = e.pageX + 'px';
            contextMenu.style.top = e.pageY + 'px';
            contextMenu.classList.remove('hidden');
            
            const index = Array.from(layerItem.parentElement.children).indexOf(layerItem);
            const realIndex = this.app.layers.length - 1 - index;
            
            contextMenu.querySelectorAll('.menu-option').forEach(option => {
                option.onclick = () => {
                    this.handleContextMenuAction(option.dataset.action, realIndex);
                    contextMenu.classList.add('hidden');
                };
            });
        });
        
        document.addEventListener('click', () => {
            contextMenu.classList.add('hidden');
        });
    }
    
    handleContextMenuAction(action, layerIndex) {
        switch(action) {
            case 'duplicate':
                this.duplicateLayer(layerIndex);
                break;
            case 'merge':
                this.mergeDown(layerIndex);
                break;
            case 'delete':
                this.deleteLayer(layerIndex);
                break;
            case 'copy':
                this.copyLayer(layerIndex);
                break;
            case 'paste':
                this.pasteLayer();
                break;
        }
    }
    
    duplicateLayer(index) {
        const originalLayer = this.app.layers[index];
        const newLayer = {
            id: Date.now(),
            name: originalLayer.name + ' copy',
            canvas: this.app.cloneCanvas(originalLayer.canvas),
            visible: true,
            opacity: originalLayer.opacity,
            blendMode: originalLayer.blendMode,
            locked: false,
            x: originalLayer.x,
            y: originalLayer.y,
            width: originalLayer.width,
            height: originalLayer.height,
            rotation: originalLayer.rotation,
            scale: { ...originalLayer.scale }
        };
        
        this.app.layers.splice(index + 1, 0, newLayer);
        this.app.currentLayerIndex = index + 1;
        this.app.saveHistory();
        this.app.updateLayersList();
        this.app.renderCanvas();
    }
    
    mergeDown(index) {
        if (index > 0) {
            const topLayer = this.app.layers[index];
            const bottomLayer = this.app.layers[index - 1];
            
            const mergedCanvas = document.createElement('canvas');
            mergedCanvas.width = Math.max(bottomLayer.canvas.width, topLayer.canvas.width);
            mergedCanvas.height = Math.max(bottomLayer.canvas.height, topLayer.canvas.height);
            const ctx = mergedCanvas.getContext('2d');
            
            ctx.save();
            ctx.globalAlpha = bottomLayer.opacity / 100;
            ctx.globalCompositeOperation = this.app.getCompositeOperation(bottomLayer.blendMode);
            ctx.translate(bottomLayer.x + bottomLayer.width/2, bottomLayer.y + bottomLayer.height/2);
            ctx.rotate(bottomLayer.rotation * Math.PI / 180);
            ctx.scale(bottomLayer.scale.x, bottomLayer.scale.y);
            ctx.drawImage(bottomLayer.canvas, -bottomLayer.width/2, -bottomLayer.height/2);
            ctx.restore();
            
            ctx.save();
            ctx.globalAlpha = topLayer.opacity / 100;
            ctx.globalCompositeOperation = this.app.getCompositeOperation(topLayer.blendMode);
            ctx.translate(topLayer.x + topLayer.width/2, topLayer.y + topLayer.height/2);
            ctx.rotate(topLayer.rotation * Math.PI / 180);
            ctx.scale(topLayer.scale.x, topLayer.scale.y);
            ctx.drawImage(topLayer.canvas, -topLayer.width/2, -topLayer.height/2);
            ctx.restore();
            
            bottomLayer.canvas = mergedCanvas;
            bottomLayer.name = 'Merged';
            bottomLayer.width = mergedCanvas.width;
            bottomLayer.height = mergedCanvas.height;
            bottomLayer.x = 0;
            bottomLayer.y = 0;
            bottomLayer.rotation = 0;
            bottomLayer.scale = { x: 1, y: 1 };
            
            this.app.layers.splice(index, 1);
            this.app.currentLayerIndex = index - 1;
            this.app.saveHistory();
            this.app.updateLayersList();
            this.app.renderCanvas();
        }
    }
    
    deleteLayer(index) {
        if (this.app.layers.length > 1) {
            this.app.layers.splice(index, 1);
            if (this.app.currentLayerIndex >= this.app.layers.length) {
                this.app.currentLayerIndex = this.app.layers.length - 1;
            }
            this.app.saveHistory();
            this.app.updateLayersList();
            this.app.renderCanvas();
        }
    }
    
    copyLayer(index) {
        this.app.clipboard = {
            type: 'layer',
            data: {
                ...this.app.layers[index],
                canvas: this.app.cloneCanvas(this.app.layers[index].canvas)
            }
        };
        
        this.showStatus('Layer copied to clipboard');
    }
    
    pasteLayer() {
        if (this.app.clipboard && this.app.clipboard.type === 'layer') {
            const newLayer = {
                ...this.app.clipboard.data,
                id: Date.now(),
                name: this.app.clipboard.data.name + ' pasted',
                canvas: this.app.cloneCanvas(this.app.clipboard.data.canvas)
            };
            
            this.app.layers.push(newLayer);
            this.app.currentLayerIndex = this.app.layers.length - 1;
            this.app.saveHistory();
            this.app.updateLayersList();
            this.app.renderCanvas();
            
            this.showStatus('Layer pasted');
        }
    }
    
    showStatus(message) {
        document.getElementById('statusMessage').textContent = message;
        setTimeout(() => {
            document.getElementById('statusMessage').textContent = 'Ready';
        }, 2000);
    }
    
    adjustLayerProperties(layer, properties) {
        Object.assign(layer, properties);
        this.app.renderCanvas();
    }
    
    getLayerBounds(layer) {
        const ctx = layer.canvas.getContext('2d');
        const imageData = ctx.getImageData(0, 0, layer.canvas.width, layer.canvas.height);
        const data = imageData.data;
        
        let minX = layer.canvas.width;
        let minY = layer.canvas.height;
        let maxX = 0;
        let maxY = 0;
        
        for (let y = 0; y < layer.canvas.height; y++) {
            for (let x = 0; x < layer.canvas.width; x++) {
                const alpha = data[(y * layer.canvas.width + x) * 4 + 3];
                if (alpha > 0) {
                    minX = Math.min(minX, x);
                    minY = Math.min(minY, y);
                    maxX = Math.max(maxX, x);
                    maxY = Math.max(maxY, y);
                }
            }
        }
        
        return {
            x: minX,
            y: minY,
            width: maxX - minX + 1,
            height: maxY - minY + 1
        };
    }
    
    trimLayer(layerIndex) {
        const layer = this.app.layers[layerIndex];
        const bounds = this.getLayerBounds(layer);
        
        if (bounds.width > 0 && bounds.height > 0) {
            const trimmedCanvas = document.createElement('canvas');
            trimmedCanvas.width = bounds.width;
            trimmedCanvas.height = bounds.height;
            const ctx = trimmedCanvas.getContext('2d');
            
            ctx.drawImage(
                layer.canvas,
                bounds.x, bounds.y, bounds.width, bounds.height,
                0, 0, bounds.width, bounds.height
            );
            
            layer.canvas = trimmedCanvas;
            layer.x += bounds.x;
            layer.y += bounds.y;
            layer.width = bounds.width;
            layer.height = bounds.height;
            
            this.app.saveHistory();
            this.app.renderCanvas();
        }
    }
    
    lockLayer(layerIndex) {
        this.app.layers[layerIndex].locked = !this.app.layers[layerIndex].locked;
        this.app.updateLayersList();
    }
    
    renameLayer(layerIndex) {
        const layer = this.app.layers[layerIndex];
        const newName = prompt('Enter new layer name:', layer.name);
        if (newName) {
            layer.name = newName;
            this.app.updateLayersList();
        }
    }
}

if (typeof app !== 'undefined') {
    app.layerManager = new LayerManager(app);
}