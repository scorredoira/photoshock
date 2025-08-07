class FiltersManager {
    constructor(app) {
        this.app = app;
        this.setupFilterMenu();
    }
    
    setupFilterMenu() {
        document.addEventListener('click', (e) => {
            if (e.target.classList.contains('menu-item') && e.target.textContent === 'Filter') {
                this.showFilterMenu(e);
            }
        });
    }
    
    showFilterMenu(e) {
        const filterMenu = document.createElement('div');
        filterMenu.className = 'context-menu';
        filterMenu.style.left = e.target.offsetLeft + 'px';
        filterMenu.style.top = (e.target.offsetTop + e.target.offsetHeight) + 'px';
        
        filterMenu.innerHTML = `
            <div class="menu-option" data-filter="gaussian-blur">Gaussian Blur...</div>
            <div class="menu-option" data-filter="radial-blur">Radial Blur...</div>
            <div class="menu-separator"></div>
            <div class="menu-option" data-filter="brightness">Brightness/Contrast...</div>
            <div class="menu-option" data-filter="hue-saturation">Hue/Saturation...</div>
            <div class="menu-separator"></div>
            <div class="menu-option" data-filter="sharpen">Sharpen</div>
            <div class="menu-option" data-filter="edge-detect">Find Edges</div>
            <div class="menu-option" data-filter="emboss">Emboss</div>
            <div class="menu-separator"></div>
            <div class="menu-option" data-filter="noise">Add Noise...</div>
            <div class="menu-option" data-filter="pixelate">Pixelate...</div>
        `;
        
        document.body.appendChild(filterMenu);
        
        filterMenu.querySelectorAll('.menu-option').forEach(option => {
            option.addEventListener('click', () => {
                this.applyFilter(option.dataset.filter);
                filterMenu.remove();
            });
        });
        
        setTimeout(() => {
            document.addEventListener('click', () => filterMenu.remove(), { once: true });
        }, 10);
    }
    
    applyFilter(filterType) {
        const layer = this.app.layers[this.app.currentLayerIndex];
        if (!layer || layer.locked) {
            alert('Please select an unlocked layer');
            return;
        }
        
        switch(filterType) {
            case 'gaussian-blur':
                this.applyGaussianBlur(layer);
                break;
            case 'radial-blur':
                this.applyRadialBlur(layer);
                break;
            case 'brightness':
                this.applyBrightnessContrast(layer);
                break;
            case 'hue-saturation':
                this.applyHueSaturation(layer);
                break;
            case 'sharpen':
                this.applySharpen(layer);
                break;
            case 'edge-detect':
                this.applyEdgeDetect(layer);
                break;
            case 'emboss':
                this.applyEmboss(layer);
                break;
            case 'noise':
                this.applyNoise(layer);
                break;
            case 'pixelate':
                this.applyPixelate(layer);
                break;
        }
    }
    
    applyGaussianBlur(layer) {
        const radius = prompt('Enter blur radius (1-20):', '5');
        if (!radius) return;
        
        const r = parseInt(radius);
        const ctx = layer.canvas.getContext('2d');
        const imageData = ctx.getImageData(0, 0, layer.canvas.width, layer.canvas.height);
        const data = imageData.data;
        const width = imageData.width;
        const height = imageData.height;
        
        const output = new Uint8ClampedArray(data);
        
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                let r = 0, g = 0, b = 0, a = 0;
                let count = 0;
                
                for (let dy = -r; dy <= r; dy++) {
                    for (let dx = -r; dx <= r; dx++) {
                        const ny = y + dy;
                        const nx = x + dx;
                        
                        if (ny >= 0 && ny < height && nx >= 0 && nx < width) {
                            const distance = Math.sqrt(dx * dx + dy * dy);
                            if (distance <= r) {
                                const weight = Math.exp(-(distance * distance) / (2 * r * r / 4));
                                const idx = (ny * width + nx) * 4;
                                
                                r += data[idx] * weight;
                                g += data[idx + 1] * weight;
                                b += data[idx + 2] * weight;
                                a += data[idx + 3] * weight;
                                count += weight;
                            }
                        }
                    }
                }
                
                const idx = (y * width + x) * 4;
                output[idx] = r / count;
                output[idx + 1] = g / count;
                output[idx + 2] = b / count;
                output[idx + 3] = a / count;
            }
        }
        
        imageData.data.set(output);
        ctx.putImageData(imageData, 0, 0);
        
        this.app.renderCanvas();
        this.app.saveHistory();
    }
    
    applyRadialBlur(layer) {
        const strength = prompt('Enter blur strength (1-20):', '10');
        if (!strength) return;
        
        const s = parseInt(strength);
        const ctx = layer.canvas.getContext('2d');
        const imageData = ctx.getImageData(0, 0, layer.canvas.width, layer.canvas.height);
        const data = imageData.data;
        const width = imageData.width;
        const height = imageData.height;
        
        const centerX = width / 2;
        const centerY = height / 2;
        const output = new Uint8ClampedArray(data);
        
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const dx = x - centerX;
                const dy = y - centerY;
                const distance = Math.sqrt(dx * dx + dy * dy);
                const angle = Math.atan2(dy, dx);
                
                let r = 0, g = 0, b = 0, a = 0;
                const samples = Math.min(s, Math.floor(distance / 10) + 1);
                
                for (let i = 0; i < samples; i++) {
                    const ratio = i / samples;
                    const offsetDistance = distance * (1 - ratio * 0.1);
                    const sampleX = Math.round(centerX + Math.cos(angle) * offsetDistance);
                    const sampleY = Math.round(centerY + Math.sin(angle) * offsetDistance);
                    
                    if (sampleX >= 0 && sampleX < width && sampleY >= 0 && sampleY < height) {
                        const idx = (sampleY * width + sampleX) * 4;
                        r += data[idx];
                        g += data[idx + 1];
                        b += data[idx + 2];
                        a += data[idx + 3];
                    }
                }
                
                const idx = (y * width + x) * 4;
                output[idx] = r / samples;
                output[idx + 1] = g / samples;
                output[idx + 2] = b / samples;
                output[idx + 3] = a / samples;
            }
        }
        
        imageData.data.set(output);
        ctx.putImageData(imageData, 0, 0);
        
        this.app.renderCanvas();
        this.app.saveHistory();
    }
    
    applyBrightnessContrast(layer) {
        const brightness = prompt('Enter brightness (-100 to 100):', '0');
        const contrast = prompt('Enter contrast (-100 to 100):', '0');
        if (!brightness || !contrast) return;
        
        const b = parseInt(brightness);
        const c = parseInt(contrast);
        
        const ctx = layer.canvas.getContext('2d');
        const imageData = ctx.getImageData(0, 0, layer.canvas.width, layer.canvas.height);
        const data = imageData.data;
        
        const factor = (259 * (c + 255)) / (255 * (259 - c));
        
        for (let i = 0; i < data.length; i += 4) {
            data[i] = factor * (data[i] - 128) + 128 + b;
            data[i + 1] = factor * (data[i + 1] - 128) + 128 + b;
            data[i + 2] = factor * (data[i + 2] - 128) + 128 + b;
        }
        
        ctx.putImageData(imageData, 0, 0);
        
        this.app.renderCanvas();
        this.app.saveHistory();
    }
    
    applyHueSaturation(layer) {
        const hue = prompt('Enter hue shift (-180 to 180):', '0');
        const saturation = prompt('Enter saturation (-100 to 100):', '0');
        if (!hue || !saturation) return;
        
        const h = parseInt(hue) / 360;
        const s = parseInt(saturation) / 100;
        
        const ctx = layer.canvas.getContext('2d');
        const imageData = ctx.getImageData(0, 0, layer.canvas.width, layer.canvas.height);
        const data = imageData.data;
        
        for (let i = 0; i < data.length; i += 4) {
            const r = data[i] / 255;
            const g = data[i + 1] / 255;
            const b = data[i + 2] / 255;
            
            const max = Math.max(r, g, b);
            const min = Math.min(r, g, b);
            const delta = max - min;
            
            let hsl_h = 0;
            let hsl_s = 0;
            const hsl_l = (max + min) / 2;
            
            if (delta !== 0) {
                hsl_s = delta / (1 - Math.abs(2 * hsl_l - 1));
                
                if (max === r) {
                    hsl_h = ((g - b) / delta + (g < b ? 6 : 0)) / 6;
                } else if (max === g) {
                    hsl_h = ((b - r) / delta + 2) / 6;
                } else {
                    hsl_h = ((r - g) / delta + 4) / 6;
                }
            }
            
            hsl_h = (hsl_h + h) % 1;
            hsl_s = Math.max(0, Math.min(1, hsl_s * (1 + s)));
            
            const c = (1 - Math.abs(2 * hsl_l - 1)) * hsl_s;
            const x = c * (1 - Math.abs((hsl_h * 6) % 2 - 1));
            const m = hsl_l - c / 2;
            
            let newR, newG, newB;
            
            if (hsl_h < 1/6) {
                newR = c; newG = x; newB = 0;
            } else if (hsl_h < 2/6) {
                newR = x; newG = c; newB = 0;
            } else if (hsl_h < 3/6) {
                newR = 0; newG = c; newB = x;
            } else if (hsl_h < 4/6) {
                newR = 0; newG = x; newB = c;
            } else if (hsl_h < 5/6) {
                newR = x; newG = 0; newB = c;
            } else {
                newR = c; newG = 0; newB = x;
            }
            
            data[i] = (newR + m) * 255;
            data[i + 1] = (newG + m) * 255;
            data[i + 2] = (newB + m) * 255;
        }
        
        ctx.putImageData(imageData, 0, 0);
        
        this.app.renderCanvas();
        this.app.saveHistory();
    }
    
    applySharpen(layer) {
        const kernel = [
            0, -1, 0,
            -1, 5, -1,
            0, -1, 0
        ];
        
        this.applyConvolution(layer, kernel);
    }
    
    applyEdgeDetect(layer) {
        const kernel = [
            -1, -1, -1,
            -1, 8, -1,
            -1, -1, -1
        ];
        
        this.applyConvolution(layer, kernel);
    }
    
    applyEmboss(layer) {
        const kernel = [
            -2, -1, 0,
            -1, 1, 1,
            0, 1, 2
        ];
        
        this.applyConvolution(layer, kernel, 128);
    }
    
    applyConvolution(layer, kernel, offset = 0) {
        const ctx = layer.canvas.getContext('2d');
        const imageData = ctx.getImageData(0, 0, layer.canvas.width, layer.canvas.height);
        const data = imageData.data;
        const width = imageData.width;
        const height = imageData.height;
        
        const output = new Uint8ClampedArray(data);
        const kernelSize = Math.sqrt(kernel.length);
        const halfKernel = Math.floor(kernelSize / 2);
        
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                let r = 0, g = 0, b = 0;
                
                for (let ky = 0; ky < kernelSize; ky++) {
                    for (let kx = 0; kx < kernelSize; kx++) {
                        const sy = y + ky - halfKernel;
                        const sx = x + kx - halfKernel;
                        
                        if (sy >= 0 && sy < height && sx >= 0 && sx < width) {
                            const idx = (sy * width + sx) * 4;
                            const kidx = ky * kernelSize + kx;
                            
                            r += data[idx] * kernel[kidx];
                            g += data[idx + 1] * kernel[kidx];
                            b += data[idx + 2] * kernel[kidx];
                        }
                    }
                }
                
                const idx = (y * width + x) * 4;
                output[idx] = r + offset;
                output[idx + 1] = g + offset;
                output[idx + 2] = b + offset;
                output[idx + 3] = data[idx + 3];
            }
        }
        
        imageData.data.set(output);
        ctx.putImageData(imageData, 0, 0);
        
        this.app.renderCanvas();
        this.app.saveHistory();
    }
    
    applyNoise(layer) {
        const amount = prompt('Enter noise amount (0-100):', '10');
        if (!amount) return;
        
        const a = parseInt(amount) / 100;
        
        const ctx = layer.canvas.getContext('2d');
        const imageData = ctx.getImageData(0, 0, layer.canvas.width, layer.canvas.height);
        const data = imageData.data;
        
        for (let i = 0; i < data.length; i += 4) {
            const noise = (Math.random() - 0.5) * 255 * a;
            data[i] = data[i] + noise;
            data[i + 1] = data[i + 1] + noise;
            data[i + 2] = data[i + 2] + noise;
        }
        
        ctx.putImageData(imageData, 0, 0);
        
        this.app.renderCanvas();
        this.app.saveHistory();
    }
    
    applyPixelate(layer) {
        const size = prompt('Enter pixel size (2-50):', '10');
        if (!size) return;
        
        const pixelSize = parseInt(size);
        
        const ctx = layer.canvas.getContext('2d');
        const imageData = ctx.getImageData(0, 0, layer.canvas.width, layer.canvas.height);
        const data = imageData.data;
        const width = imageData.width;
        const height = imageData.height;
        
        for (let y = 0; y < height; y += pixelSize) {
            for (let x = 0; x < width; x += pixelSize) {
                let r = 0, g = 0, b = 0, a = 0;
                let count = 0;
                
                for (let dy = 0; dy < pixelSize && y + dy < height; dy++) {
                    for (let dx = 0; dx < pixelSize && x + dx < width; dx++) {
                        const idx = ((y + dy) * width + (x + dx)) * 4;
                        r += data[idx];
                        g += data[idx + 1];
                        b += data[idx + 2];
                        a += data[idx + 3];
                        count++;
                    }
                }
                
                r = r / count;
                g = g / count;
                b = b / count;
                a = a / count;
                
                for (let dy = 0; dy < pixelSize && y + dy < height; dy++) {
                    for (let dx = 0; dx < pixelSize && x + dx < width; dx++) {
                        const idx = ((y + dy) * width + (x + dx)) * 4;
                        data[idx] = r;
                        data[idx + 1] = g;
                        data[idx + 2] = b;
                        data[idx + 3] = a;
                    }
                }
            }
        }
        
        ctx.putImageData(imageData, 0, 0);
        
        this.app.renderCanvas();
        this.app.saveHistory();
    }
}

if (typeof app !== 'undefined') {
    app.filtersManager = new FiltersManager(app);
}