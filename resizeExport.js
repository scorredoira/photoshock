class ResizeExportManager {
    constructor(app) {
        this.app = app;
        this.panel = document.getElementById('resizeExportPanel');
        this.originalWidth = 800;
        this.originalHeight = 600;
        this.currentWidth = 800;
        this.currentHeight = 600;
        this.aspectRatio = 1;
        this.isDragging = false;
        this.dragOffset = { x: 0, y: 0 };
        this.isPreviewMode = false;
        this.originalCanvasSize = { width: 800, height: 600 };
        this.originalLayerStates = null;
        
        this.init();
    }
    
    init() {
        this.setupElements();
        this.setupEventListeners();
        this.makeDialogDraggable();
    }
    
    setupElements() {
        this.elements = {
            closeBtn: document.getElementById('closeResizePanel'),
            cancelBtn: document.getElementById('cancelResize'),
            exportBtn: document.getElementById('exportImage'),
            
            currentWidthSpan: document.getElementById('currentWidth'),
            currentHeightSpan: document.getElementById('currentHeight'),
            fileSizeSpan: document.getElementById('fileSize'),
            
            scaleSlider: document.getElementById('scaleSlider'),
            scaleValue: document.getElementById('scaleValue'),
            
            widthInput: document.getElementById('widthInput'),
            heightInput: document.getElementById('heightInput'),
            maintainAspectRatio: document.getElementById('maintainAspectRatio'),
            
            filenameInput: document.getElementById('filenameInput'),
            formatSelect: document.getElementById('formatSelect'),
            qualityGroup: document.getElementById('qualityGroup'),
            qualitySlider: document.getElementById('qualitySlider'),
            qualityValue: document.getElementById('qualityValue'),
            estimatedSize: document.getElementById('estimatedSize'),
            applyToCanvas: document.getElementById('applyToCanvas')
        };
    }
    
    setupEventListeners() {
        this.elements.closeBtn.addEventListener('click', () => this.close());
        this.elements.cancelBtn.addEventListener('click', () => this.close());
        this.elements.exportBtn.addEventListener('click', () => this.exportImage());
        
        this.elements.scaleSlider.addEventListener('input', (e) => {
            const scale = parseInt(e.target.value);
            this.updateScale(scale);
        });
        
        this.elements.widthInput.addEventListener('input', (e) => {
            const width = parseInt(e.target.value) || 1;
            this.updateDimensions(width, null);
        });
        
        this.elements.heightInput.addEventListener('input', (e) => {
            const height = parseInt(e.target.value) || 1;
            this.updateDimensions(null, height);
        });
        
        this.elements.formatSelect.addEventListener('change', (e) => {
            const format = e.target.value;
            if (format === 'jpg' || format === 'webp') {
                this.elements.qualityGroup.style.display = 'block';
            } else {
                this.elements.qualityGroup.style.display = 'none';
            }
            this.updateEstimatedSize();
        });
        
        this.elements.qualitySlider.addEventListener('input', (e) => {
            this.elements.qualityValue.textContent = e.target.value;
            this.updateEstimatedSize();
        });
    }
    
    makeDialogDraggable() {
        const header = this.panel.querySelector('.panel-header');
        
        header.addEventListener('mousedown', (e) => {
            if (e.target.tagName === 'BUTTON') return;
            
            this.isDragging = true;
            const rect = this.panel.getBoundingClientRect();
            this.dragOffset.x = e.clientX - rect.left;
            this.dragOffset.y = e.clientY - rect.top;
            
            document.addEventListener('mousemove', this.handleDrag.bind(this));
            document.addEventListener('mouseup', this.stopDrag.bind(this));
        });
    }
    
    handleDrag(e) {
        if (!this.isDragging) return;
        
        const x = e.clientX - this.dragOffset.x;
        const y = e.clientY - this.dragOffset.y;
        
        this.panel.style.left = x + 'px';
        this.panel.style.top = y + 'px';
        this.panel.style.transform = 'none';
    }
    
    stopDrag() {
        this.isDragging = false;
        document.removeEventListener('mousemove', this.handleDrag);
        document.removeEventListener('mouseup', this.stopDrag);
    }
    
    open() {
        const canvas = this.app.canvas;
        
        // Store original canvas size for restoration
        this.originalCanvasSize = {
            width: canvas.width,
            height: canvas.height
        };
        
        this.originalWidth = canvas.width;
        this.originalHeight = canvas.height;
        this.currentWidth = canvas.width;
        this.currentHeight = canvas.height;
        this.aspectRatio = canvas.width / canvas.height;
        this.isPreviewMode = true;
        this.originalLayerStates = null;
        
        this.elements.currentWidthSpan.textContent = canvas.width;
        this.elements.currentHeightSpan.textContent = canvas.height;
        this.elements.widthInput.value = canvas.width;
        this.elements.heightInput.value = canvas.height;
        this.elements.scaleSlider.value = 100;
        this.elements.scaleValue.textContent = 100;
        
        // Set default filename with copy suffix
        const originalName = this.app.originalFileName || 'image';
        const baseName = originalName.replace(/\.[^/.]+$/, "").replace(/ - copia$/, ''); // Remove extension and existing " - copia"
        this.elements.filenameInput.value = baseName + ' - copia';
        
        // Detect and set original format
        const originalFormat = this.app.originalFormat || 'png';
        this.elements.formatSelect.value = originalFormat;
        
        // Show/hide quality controls based on format
        if (originalFormat === 'jpg' || originalFormat === 'webp') {
            this.elements.qualityGroup.style.display = 'block';
        } else {
            this.elements.qualityGroup.style.display = 'none';
        }
        
        this.updateFileSize();
        this.updateEstimatedSize();
        
        this.panel.classList.remove('hidden');
        // Reset to default position (top-right)
        this.panel.style.top = '30px';
        this.panel.style.right = '30px';
        this.panel.style.left = 'auto';
        this.panel.style.transform = 'none';
    }
    
    close() {
        // Always restore original canvas size when closing/canceling
        this.restoreOriginalSize();
        this.panel.classList.add('hidden');
    }
    
    updateScale(scale) {
        this.elements.scaleValue.textContent = scale;
        
        this.currentWidth = Math.round(this.originalWidth * scale / 100);
        this.currentHeight = Math.round(this.originalHeight * scale / 100);
        
        this.elements.widthInput.value = this.currentWidth;
        this.elements.heightInput.value = this.currentHeight;
        this.elements.currentWidthSpan.textContent = this.currentWidth;
        this.elements.currentHeightSpan.textContent = this.currentHeight;
        
        this.updateEstimatedSize();
        
        // Apply preview if in preview mode
        if (this.isPreviewMode) {
            this.applyPreview();
        }
    }
    
    updateDimensions(width, height) {
        if (this.elements.maintainAspectRatio.checked) {
            if (width !== null) {
                this.currentWidth = width;
                this.currentHeight = Math.round(width / this.aspectRatio);
                this.elements.heightInput.value = this.currentHeight;
            } else if (height !== null) {
                this.currentHeight = height;
                this.currentWidth = Math.round(height * this.aspectRatio);
                this.elements.widthInput.value = this.currentWidth;
            }
        } else {
            if (width !== null) this.currentWidth = width;
            if (height !== null) this.currentHeight = height;
        }
        
        this.elements.currentWidthSpan.textContent = this.currentWidth;
        this.elements.currentHeightSpan.textContent = this.currentHeight;
        
        const scale = Math.round((this.currentWidth / this.originalWidth) * 100);
        this.elements.scaleSlider.value = scale;
        this.elements.scaleValue.textContent = scale;
        
        this.updateEstimatedSize();
        
        // Apply preview if in preview mode
        if (this.isPreviewMode) {
            this.applyPreview();
        }
    }
    
    applyPreview() {
        // Calculate scale factors
        const scaleX = this.currentWidth / this.originalWidth;
        const scaleY = this.currentHeight / this.originalHeight;
        
        // Temporarily resize the canvas for preview
        const canvas = this.app.canvas;
        canvas.width = this.currentWidth;
        canvas.height = this.currentHeight;
        
        // Update the info panel
        document.getElementById('canvasWidth').textContent = this.currentWidth;
        document.getElementById('canvasHeight').textContent = this.currentHeight;
        
        // Temporarily scale all layers for preview
        if (!this.originalLayerStates) {
            this.originalLayerStates = this.app.layers.map(layer => ({
                width: layer.width,
                height: layer.height,
                scale: { ...layer.scale }
            }));
        }
        
        this.app.layers.forEach((layer, index) => {
            layer.width = this.originalLayerStates[index].width * scaleX;
            layer.height = this.originalLayerStates[index].height * scaleY;
            layer.scale.x = this.originalLayerStates[index].scale.x * scaleX;
            layer.scale.y = this.originalLayerStates[index].scale.y * scaleY;
        });
        
        // Re-render the canvas with new dimensions
        this.app.renderCanvas();
        
        // Update navigator if it exists
        if (this.app.updateNavigator) {
            this.app.updateNavigator();
        }
    }
    
    restoreOriginalSize() {
        if (!this.isPreviewMode) {
            return; // Nothing to restore if not in preview mode
        }
        
        // Restore the original canvas size
        const canvas = this.app.canvas;
        canvas.width = this.originalCanvasSize.width;
        canvas.height = this.originalCanvasSize.height;
        
        // Update the info panel
        document.getElementById('canvasWidth').textContent = this.originalCanvasSize.width;
        document.getElementById('canvasHeight').textContent = this.originalCanvasSize.height;
        
        // Restore original layer states
        if (this.originalLayerStates) {
            this.app.layers.forEach((layer, index) => {
                if (this.originalLayerStates[index]) {
                    layer.width = this.originalLayerStates[index].width;
                    layer.height = this.originalLayerStates[index].height;
                    layer.scale = { ...this.originalLayerStates[index].scale };
                }
            });
            this.originalLayerStates = null;
        }
        
        // Re-render the canvas with original dimensions
        this.app.renderCanvas();
        
        // Update navigator if it exists
        if (this.app.updateNavigator) {
            this.app.updateNavigator();
        }
        
        this.isPreviewMode = false;
    }
    
    updateFileSize() {
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = this.app.canvas.width;
        tempCanvas.height = this.app.canvas.height;
        const tempCtx = tempCanvas.getContext('2d');
        
        this.app.renderComposite(tempCtx);
        
        tempCanvas.toBlob((blob) => {
            if (blob) {
                const sizeInKB = (blob.size / 1024).toFixed(2);
                this.elements.fileSizeSpan.textContent = `${sizeInKB} KB`;
            }
        }, 'image/png');
    }
    
    updateEstimatedSize() {
        const format = this.elements.formatSelect.value;
        const quality = this.elements.qualitySlider.value / 100;
        
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = this.currentWidth;
        tempCanvas.height = this.currentHeight;
        const tempCtx = tempCanvas.getContext('2d');
        
        tempCtx.fillStyle = 'white';
        tempCtx.fillRect(0, 0, tempCanvas.width, tempCanvas.height);
        
        const sourceCanvas = document.createElement('canvas');
        sourceCanvas.width = this.app.canvas.width;
        sourceCanvas.height = this.app.canvas.height;
        const sourceCtx = sourceCanvas.getContext('2d');
        this.app.renderComposite(sourceCtx);
        
        tempCtx.drawImage(sourceCanvas, 0, 0, this.currentWidth, this.currentHeight);
        
        let mimeType;
        switch (format) {
            case 'jpg':
                mimeType = 'image/jpeg';
                break;
            case 'webp':
                mimeType = 'image/webp';
                break;
            default:
                mimeType = 'image/png';
        }
        
        tempCanvas.toBlob((blob) => {
            if (blob) {
                const sizeInKB = (blob.size / 1024).toFixed(2);
                const sizeInMB = (blob.size / (1024 * 1024)).toFixed(2);
                
                if (blob.size < 1024 * 1024) {
                    this.elements.estimatedSize.textContent = `~${sizeInKB} KB`;
                } else {
                    this.elements.estimatedSize.textContent = `~${sizeInMB} MB`;
                }
            }
        }, mimeType, quality);
    }
    
    exportImage() {
        const format = this.elements.formatSelect.value;
        const quality = this.elements.qualitySlider.value / 100;
        const filename = this.elements.filenameInput.value || 'image';
        
        // Create export canvas with target size
        const exportCanvas = document.createElement('canvas');
        exportCanvas.width = this.currentWidth;
        exportCanvas.height = this.currentHeight;
        const exportCtx = exportCanvas.getContext('2d');
        
        if (format === 'jpg') {
            exportCtx.fillStyle = 'white';
            exportCtx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
        }
        
        // Get the original canvas size from when we started
        const originalW = this.originalCanvasSize.width;
        const originalH = this.originalCanvasSize.height;
        
        
        // Create a temporary canvas at original size and render the original layers
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = originalW;
        tempCanvas.height = originalH;
        const tempCtx = tempCanvas.getContext('2d');
        
        // Render layers using their ORIGINAL state (not current preview state)
        if (this.originalLayerStates) {
            this.originalLayerStates.forEach((originalState, index) => {
                const layer = this.app.layers[index];
                if (layer && layer.visible && layer.opacity > 0) {
                    tempCtx.save();
                    tempCtx.globalAlpha = layer.opacity / 100;
                    tempCtx.globalCompositeOperation = this.app.getCompositeOperation(layer.blendMode);
                    tempCtx.drawImage(
                        layer.canvas, 
                        layer.x, 
                        layer.y,
                        originalState.width * originalState.scale.x,
                        originalState.height * originalState.scale.y
                    );
                    tempCtx.restore();
                }
            });
        } else {
            // Fallback: use current layers
            this.app.layers.forEach(layer => {
                if (layer.visible && layer.opacity > 0) {
                    tempCtx.save();
                    tempCtx.globalAlpha = layer.opacity / 100;
                    tempCtx.globalCompositeOperation = this.app.getCompositeOperation(layer.blendMode);
                    tempCtx.drawImage(layer.canvas, layer.x, layer.y);
                    tempCtx.restore();
                }
            });
        }
        
        // Now scale the complete image to export size
        exportCtx.drawImage(tempCanvas, 0, 0, this.currentWidth, this.currentHeight);
        
        let mimeType;
        switch (format) {
            case 'jpg':
                mimeType = 'image/jpeg';
                break;
            case 'webp':
                mimeType = 'image/webp';
                break;
            default:
                mimeType = 'image/png';
        }
        
        exportCanvas.toBlob((blob) => {
            if (blob) {
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${filename}.${format}`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
                
                // Check if we should apply the resize permanently to the canvas
                if (this.elements.applyToCanvas.checked) {
                    this.applyResizePermanently();
                } else {
                    // Just close and restore original size
                    this.close();
                }
                
                this.app.showStatus(`Image exported as ${filename}.${format}`);
            }
        }, mimeType, quality);
    }
    
    applyResizePermanently() {
        // Calculate scale factors
        const scaleX = this.currentWidth / this.originalWidth;
        const scaleY = this.currentHeight / this.originalHeight;
        
        // Resize all layers permanently
        this.app.layers.forEach((layer, index) => {
            const oldCanvas = layer.canvas;
            const originalState = this.originalLayerStates ? this.originalLayerStates[index] : null;
            
            // Create new canvas with scaled dimensions
            const newCanvas = document.createElement('canvas');
            newCanvas.width = Math.round((originalState ? originalState.width : layer.width) * scaleX);
            newCanvas.height = Math.round((originalState ? originalState.height : layer.height) * scaleY);
            const newCtx = newCanvas.getContext('2d');
            
            // Draw the original layer content scaled to the new size
            newCtx.drawImage(oldCanvas, 0, 0, newCanvas.width, newCanvas.height);
            
            // Update layer properties
            layer.canvas = newCanvas;
            layer.width = newCanvas.width;
            layer.height = newCanvas.height;
            layer.x = Math.round(layer.x * scaleX);
            layer.y = Math.round(layer.y * scaleY);
            layer.scale = { x: 1, y: 1 }; // Reset scale since we've baked it into the canvas
        });
        
        // Update canvas size permanently
        this.app.canvas.width = this.currentWidth;
        this.app.canvas.height = this.currentHeight;
        
        // Update info panel
        document.getElementById('canvasWidth').textContent = this.currentWidth;
        document.getElementById('canvasHeight').textContent = this.currentHeight;
        
        // Clear the stored original states
        this.originalLayerStates = null;
        this.isPreviewMode = false;
        
        // Re-render the canvas
        this.app.renderCanvas();
        
        // Update navigator if it exists
        if (this.app.updateNavigator) {
            this.app.updateNavigator();
        }
        
        // Close the panel
        this.panel.classList.add('hidden');
        
        // Save this change to history
        if (this.app.saveHistory) {
            this.app.saveHistory();
        }
    }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', function() {
    if (typeof app !== 'undefined') {
        app.resizeExportManager = new ResizeExportManager(app);
    }
});

// Also try to initialize immediately if app exists
if (typeof app !== 'undefined') {
    app.resizeExportManager = new ResizeExportManager(app);
}