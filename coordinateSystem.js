/**
 * CoordinateSystem - Unified coordinate handling for Photoshock
 * 
 * This library solves the fundamental problem where:
 * - Visual selection rectangles use DOM coordinates (with zoom/pan)
 * - Content positioning uses canvas layer coordinates (without zoom/pan)
 * 
 * The solution: ALL positioning operations use a single "canvas coordinates" system
 * that represents actual pixel positions on the main canvas, independent of zoom/pan.
 */
class CoordinateSystem {
    constructor(app) {
        this.app = app;
    }
    
    /**
     * CANVAS COORDINATES: The single source of truth
     * These are pixel positions on the main canvas, without any zoom/pan transformations
     */
    
    // Convert mouse event coordinates to canvas coordinates
    mouseToCanvas(mouseX, mouseY) {
        const rect = this.app.canvas.getBoundingClientRect();
        const canvasX = (mouseX - rect.left) / this.app.zoom;
        const canvasY = (mouseY - rect.top) / this.app.zoom;
        return { x: canvasX, y: canvasY };
    }
    
    // Convert canvas coordinates to visual DOM coordinates (for selection rectangles)
    canvasToVisual(canvasX, canvasY) {
        // Get the actual offset based on canvas position within wrapper
        const canvasRect = this.app.canvas.getBoundingClientRect();
        const wrapperRect = document.getElementById('canvasWrapper').getBoundingClientRect();
        const offsetX = canvasRect.left - wrapperRect.left;
        const offsetY = canvasRect.top - wrapperRect.top;
        
        const visualX = canvasX * this.app.zoom + offsetX;
        const visualY = canvasY * this.app.zoom + offsetY;
        
        console.log(`🎯 canvasToVisual: canvas(${canvasX}, ${canvasY}) * zoom(${this.app.zoom}) + offset(${offsetX}, ${offsetY}) = visual(${visualX}, ${visualY})`);
        
        return { x: visualX, y: visualY };
    }
    
    // Convert canvas coordinates to layer coordinates for drawing operations
    canvasToLayer(canvasX, canvasY, layer) {
        const layerX = canvasX - layer.x;
        const layerY = canvasY - layer.y;
        return { x: layerX, y: layerY };
    }
    
    // Convert layer coordinates back to canvas coordinates
    layerToCanvas(layerX, layerY, layer) {
        const canvasX = layerX + layer.x;
        const canvasY = layerY + layer.y;
        return { x: canvasX, y: canvasY };
    }
    
    /**
     * UNIFIED POSITIONING API
     * All position operations should use these methods
     */
    
    // Position a DOM element (like selection rectangle) using canvas coordinates
    positionVisualElement(element, canvasX, canvasY, width = null, height = null) {
        const visual = this.canvasToVisual(canvasX, canvasY);
        element.style.left = visual.x + 'px';
        element.style.top = visual.y + 'px';
        
        if (width !== null && height !== null) {
            element.style.width = (width * this.app.zoom) + 'px';
            element.style.height = (height * this.app.zoom) + 'px';
        }
        
        console.log(`🎨 Element positioned: left=${element.style.left}, top=${element.style.top}, width=${element.style.width}, height=${element.style.height}`);
    }
    
    // Draw content on a layer using canvas coordinates
    drawOnLayer(layerCanvas, content, canvasX, canvasY, layer) {
        const layerCoords = this.canvasToLayer(canvasX, canvasY, layer);
        const ctx = layerCanvas.getContext('2d');
        ctx.drawImage(content, layerCoords.x, layerCoords.y);
    }
    
    // Create a bounds object in canvas coordinates
    createBounds(canvasX, canvasY, width, height) {
        return {
            x: canvasX,
            y: canvasY,
            width: width,
            height: height
        };
    }
    
    // Check if canvas coordinates are within bounds
    isPointInBounds(canvasX, canvasY, bounds) {
        return canvasX >= bounds.x && 
               canvasX <= bounds.x + bounds.width &&
               canvasY >= bounds.y && 
               canvasY <= bounds.y + bounds.height;
    }
    
    /**
     * SELECTION MANAGEMENT
     * Unified methods for handling selections in canvas coordinates
     */
    
    // Create a selection bounds from mouse coordinates
    createSelectionFromMouse(startMouseX, startMouseY, endMouseX, endMouseY) {
        const start = this.mouseToCanvas(startMouseX, startMouseY);
        const end = this.mouseToCanvas(endMouseX, endMouseY);
        
        // Normalize bounds (handle negative selections)
        const x = Math.min(start.x, end.x);
        const y = Math.min(start.y, end.y);
        const width = Math.abs(end.x - start.x);
        const height = Math.abs(end.y - start.y);
        
        return this.createBounds(x, y, width, height);
    }
    
    // Update a visual selection element to match canvas bounds
    updateSelectionVisual(element, bounds) {
        this.positionVisualElement(element, bounds.x, bounds.y, bounds.width, bounds.height);
    }
    
    /**
     * CONTENT MANAGEMENT
     * Unified methods for content positioning and drawing
     */
    
    // Extract content from a layer at the specified canvas bounds
    extractContentFromLayer(layer, bounds) {
        const layerStart = this.canvasToLayer(bounds.x, bounds.y, layer);
        
        // Create extraction canvas
        const canvas = document.createElement('canvas');
        canvas.width = bounds.width;
        canvas.height = bounds.height;
        const ctx = canvas.getContext('2d');
        
        // Extract with proper layer coordinate conversion
        try {
            ctx.drawImage(
                layer.canvas,
                layerStart.x, layerStart.y, bounds.width, bounds.height,
                0, 0, bounds.width, bounds.height
            );
        } catch (e) {
            console.warn('Content extraction outside layer bounds:', e);
        }
        
        return canvas;
    }
    
    // Clear a specific area in a layer using canvas coordinates
    clearLayerArea(layer, bounds) {
        const layerStart = this.canvasToLayer(bounds.x, bounds.y, layer);
        const ctx = layer.canvas.getContext('2d');
        ctx.clearRect(layerStart.x, layerStart.y, bounds.width, bounds.height);
    }
    
    // Position content on a layer using canvas coordinates (the unified way)
    positionContentOnLayer(layer, content, canvasX, canvasY, clearFirst = false) {
        const ctx = layer.canvas.getContext('2d');
        
        if (clearFirst) {
            ctx.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
        }
        
        this.drawOnLayer(layer.canvas, content, canvasX, canvasY, layer);
    }
    
    /**
     * DEBUG UTILITIES
     */
    
    logCoordinates(label, canvasX, canvasY, layer = null) {
        const visual = this.canvasToVisual(canvasX, canvasY);
        console.log(`🎯 ${label}:`);
        console.log(`   Canvas: (${canvasX.toFixed(1)}, ${canvasY.toFixed(1)})`);
        console.log(`   Visual: (${visual.x.toFixed(1)}, ${visual.y.toFixed(1)})`);
        if (layer) {
            const layerCoords = this.canvasToLayer(canvasX, canvasY, layer);
            console.log(`   Layer:  (${layerCoords.x.toFixed(1)}, ${layerCoords.y.toFixed(1)})`);
        }
    }
    
    // Validate that visual and content positions match
    validateSync(bounds, contentElement, layer) {
        console.log('🔍 COORDINATE SYNC VALIDATION:');
        this.logCoordinates('Selection Bounds', bounds.x, bounds.y, layer);
        
        const visualPos = this.canvasToVisual(bounds.x, bounds.y);
        const actualVisualLeft = parseFloat(contentElement.style.left);
        const actualVisualTop = parseFloat(contentElement.style.top);
        
        const deltaX = Math.abs(visualPos.x - actualVisualLeft);
        const deltaY = Math.abs(visualPos.y - actualVisualTop);
        
        if (deltaX > 1 || deltaY > 1) {
            console.error('❌ DESYNC DETECTED!');
            console.error(`   Expected visual: (${visualPos.x.toFixed(1)}, ${visualPos.y.toFixed(1)})`);
            console.error(`   Actual visual:   (${actualVisualLeft.toFixed(1)}, ${actualVisualTop.toFixed(1)})`);
            console.error(`   Delta:           (${deltaX.toFixed(1)}, ${deltaY.toFixed(1)})`);
        } else {
            console.log('✅ Coordinates are synchronized');
        }
    }
}