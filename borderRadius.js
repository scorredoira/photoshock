class BorderRadiusManager {
    constructor(app) {
        this.app = app;
        this.panel = document.getElementById('borderRadiusPanel');
        this.previewCanvas = document.getElementById('borderRadiusPreview');
        this.previewCtx = this.previewCanvas.getContext('2d');
        this.isDragging = false;
        this.dragOffset = { x: 0, y: 0 };
        
        this.currentRadius = {
            tl: 0, // top-left
            tr: 0, // top-right
            bl: 0, // bottom-left
            br: 0  // bottom-right
        };
        
        this.uniformRadius = true;
        
        this.init();
    }
    
    init() {
        this.setupElements();
        this.setupEventListeners();
        this.makeDialogDraggable();
    }
    
    setupElements() {
        this.elements = {
            closeBtn: document.getElementById('closeBorderRadiusPanel'),
            cancelBtn: document.getElementById('cancelBorderRadius'),
            applyBtn: document.getElementById('applyBorderRadius'),
            
            radiusSlider: document.getElementById('radiusSlider'),
            radiusValue: document.getElementById('radiusValue'),
            
            uniformRadius: document.getElementById('uniformRadius'),
            individualCorners: document.getElementById('individualCorners'),
            
            tlRadius: document.getElementById('tlRadius'),
            trRadius: document.getElementById('trRadius'),
            blRadius: document.getElementById('blRadius'),
            brRadius: document.getElementById('brRadius'),
            
            selectionPreview: document.getElementById('selectionPreview')
        };
    }
    
    setupEventListeners() {
        this.elements.closeBtn.addEventListener('click', () => this.close());
        this.elements.cancelBtn.addEventListener('click', () => this.close());
        this.elements.applyBtn.addEventListener('click', () => this.applyBorderRadius());
        
        this.elements.radiusSlider.addEventListener('input', (e) => {
            const value = parseInt(e.target.value);
            this.updateRadius(value);
        });
        
        this.elements.uniformRadius.addEventListener('change', (e) => {
            this.uniformRadius = e.target.checked;
            if (this.uniformRadius) {
                this.elements.individualCorners.classList.add('hidden');
                const radius = this.currentRadius.tl;
                this.currentRadius = { tl: radius, tr: radius, bl: radius, br: radius };
            } else {
                this.elements.individualCorners.classList.remove('hidden');
            }
            this.updatePreview();
        });
        
        // Individual corner inputs
        this.elements.tlRadius.addEventListener('input', (e) => this.updateCorner('tl', e.target.value));
        this.elements.trRadius.addEventListener('input', (e) => this.updateCorner('tr', e.target.value));
        this.elements.blRadius.addEventListener('input', (e) => this.updateCorner('bl', e.target.value));
        this.elements.brRadius.addEventListener('input', (e) => this.updateCorner('br', e.target.value));
    }
    
    updateCorner(corner, value) {
        this.currentRadius[corner] = parseInt(value) || 0;
        this.updatePreview();
    }
    
    updateRadius(value) {
        this.elements.radiusValue.textContent = value;
        
        if (this.uniformRadius) {
            this.currentRadius = { tl: value, tr: value, bl: value, br: value };
        } else {
            // Update all visible individual inputs
            this.currentRadius.tl = parseInt(this.elements.tlRadius.value) || 0;
            this.currentRadius.tr = parseInt(this.elements.trRadius.value) || 0;
            this.currentRadius.bl = parseInt(this.elements.blRadius.value) || 0;
            this.currentRadius.br = parseInt(this.elements.brRadius.value) || 0;
        }
        
        this.updateIndividualInputs();
        this.updatePreview();
    }
    
    updateIndividualInputs() {
        this.elements.tlRadius.value = this.currentRadius.tl;
        this.elements.trRadius.value = this.currentRadius.tr;
        this.elements.blRadius.value = this.currentRadius.bl;
        this.elements.brRadius.value = this.currentRadius.br;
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
        // Check if there's an active selection
        if (!this.app.toolsManager || !this.app.toolsManager.selection.active) {
            this.app.showStatus('No active selection. Make a selection first.');
            return;
        }
        
        // Reset values
        this.currentRadius = { tl: 0, tr: 0, bl: 0, br: 0 };
        this.uniformRadius = true;
        
        this.elements.radiusSlider.value = 0;
        this.elements.radiusValue.textContent = '0';
        this.elements.uniformRadius.checked = true;
        this.elements.individualCorners.classList.add('hidden');
        
        this.updateIndividualInputs();
        this.updatePreview();
        
        this.panel.classList.remove('hidden');
        
        // Reset to default position
        this.panel.style.top = '50%';
        this.panel.style.left = '50%';
        this.panel.style.transform = 'translate(-50%, -50%)';
    }
    
    close() {
        this.panel.classList.add('hidden');
    }
    
    updatePreview() {
        const ctx = this.previewCtx;
        const canvas = this.previewCanvas;
        
        // Clear canvas
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        // Draw a sample rectangle to show the border radius effect
        const rect = {
            x: 50,
            y: 37.5,
            width: 100,
            height: 75
        };
        
        // Draw the rounded rectangle
        this.drawRoundedRect(ctx, rect.x, rect.y, rect.width, rect.height, this.currentRadius);
        
        // Update the CSS preview as well
        const preview = this.elements.selectionPreview;
        const borderRadius = `${this.currentRadius.tl}px ${this.currentRadius.tr}px ${this.currentRadius.br}px ${this.currentRadius.bl}px`;
        preview.style.borderRadius = borderRadius;
    }
    
    drawRoundedRect(ctx, x, y, width, height, radius) {
        // Constrain radii to reasonable values
        const maxRadius = Math.min(width, height) / 2;
        const r = {
            tl: Math.min(radius.tl, maxRadius),
            tr: Math.min(radius.tr, maxRadius),
            bl: Math.min(radius.bl, maxRadius),
            br: Math.min(radius.br, maxRadius)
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
        
        // Fill with semi-transparent color
        ctx.fillStyle = 'rgba(0, 120, 215, 0.3)';
        ctx.fill();
        
        // Stroke with dashed line (marching ants effect)
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.setLineDash([]);
    }
    
    applyBorderRadius() {
        if (!this.app.toolsManager || !this.app.toolsManager.selection.active) {
            this.app.showStatus('No active selection to modify.');
            return;
        }
        
        // Store the border radius settings in the selection
        this.app.toolsManager.selection.borderRadius = { ...this.currentRadius };
        
        // Update the visual selection to show rounded corners
        this.app.toolsManager.updateSelectionDisplay();
        
        this.app.showStatus(`Border radius applied: ${this.currentRadius.tl}px`);
        this.close();
    }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', function() {
    if (typeof app !== 'undefined') {
        app.borderRadiusManager = new BorderRadiusManager(app);
    }
});

// Also try to initialize immediately if app exists
if (typeof app !== 'undefined') {
    app.borderRadiusManager = new BorderRadiusManager(app);
}