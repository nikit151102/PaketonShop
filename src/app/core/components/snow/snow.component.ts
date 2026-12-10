import {
  AfterViewInit,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  ViewChild,
  inject,
} from '@angular/core';

interface Snowflake {
  x: number;
  y: number;
  size: number;
  vx: number;
  vy: number;
  phase: number;
  sway: number;
  rotation: number;
  spin: number;
  sprite: HTMLCanvasElement;
}

@Component({
  selector: 'app-snow',
  standalone: true,
  templateUrl: './snow.component.html',
  styleUrl: './snow.component.css',
})
export class SnowComponent implements AfterViewInit, OnDestroy {
  @ViewChild('snowCanvas', { static: true })
  private canvasRef!: ElementRef<HTMLCanvasElement>;

  private readonly zone = inject(NgZone);
  private canvas!: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null = null;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private flakes: Snowflake[] = [];
  private sprites: HTMLCanvasElement[] = [];
  private rafId: number | null = null;
  private destroyed = false;
  private reduceMotion = false;
  private mediaQuery?: MediaQueryList;
  private lastFrameTime = 0;
  private readonly frameInterval = 1000 / 30;

  private readonly onResize = () => {
    this.resize();
    this.initFlakes();
  };

  private readonly onVisibilityChange = () => {
    if (document.hidden) this.stop();
    else this.start();
  };

  private readonly onMotionPreferenceChange = (event: MediaQueryListEvent) => {
    this.reduceMotion = event.matches;
    if (this.reduceMotion) {
      this.stop();
      this.clearCanvas();
    } else if (!document.hidden) {
      this.start();
    }
  };

  ngAfterViewInit(): void {
    this.canvas = this.canvasRef.nativeElement;
    document.body.appendChild(this.canvas);

    Object.assign(this.canvas.style, {
      position: 'fixed',
      inset: '0',
      width: '100vw',
      height: '100vh',
      zIndex: '2147483000',
      pointerEvents: 'none',
      userSelect: 'none',
      display: 'block',
    });

    this.ctx = this.canvas.getContext('2d', { alpha: true });
    if (!this.ctx) return;

    this.mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    this.zone.runOutsideAngular(() => {
      this.reduceMotion = this.mediaQuery!.matches;
      window.addEventListener('resize', this.onResize, { passive: true });
      document.addEventListener('visibilitychange', this.onVisibilityChange);
      this.mediaQuery!.addEventListener('change', this.onMotionPreferenceChange);

      this.createSprites();
      this.resize();
      this.initFlakes();

      if (!this.reduceMotion && !document.hidden) this.start();
    });
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.stop();
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.mediaQuery?.removeEventListener('change', this.onMotionPreferenceChange);
    this.canvas?.remove();
  }

  private random(min: number, max: number): number {
    return Math.random() * (max - min) + min;
  }

  /**
   * Render three crystalline snowflake sprites once.
   * Animation frames only drawImage() these cached sprites.
   */
  private createSprites(): void {
    const sizes = [7, 10, 13];

    this.sprites = sizes.map((size) => {
      const sprite = document.createElement('canvas');
      const padding = 5;
      const side = size + padding * 2;
      sprite.width = side * 2;
      sprite.height = side * 2;

      const ctx = sprite.getContext('2d');
      if (!ctx) return sprite;

      ctx.scale(2, 2);
      ctx.translate(side / 2, side / 2);
      ctx.strokeStyle = '#b7dff5';
      ctx.lineWidth = 1.35;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const radius = size / 2;
      for (let arm = 0; arm < 6; arm++) {
        const angle = (Math.PI * 2 * arm) / 6;
        const ux = Math.cos(angle);
        const uy = Math.sin(angle);

        ctx.beginPath();
        ctx.moveTo(-ux * radius, -uy * radius);
        ctx.lineTo(ux * radius, uy * radius);
        ctx.stroke();

        const branchStart = radius * 0.48;
        const branchLength = radius * 0.38;
        const branchAngle = Math.PI / 4.2;

        for (const sign of [-1, 1]) {
          const bx = ux * branchStart;
          const by = uy * branchStart;
          const a = angle + Math.PI + sign * branchAngle;

          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(
            bx + Math.cos(a) * branchLength,
            by + Math.sin(a) * branchLength,
          );
          ctx.stroke();
        }
      }

      // Very small center sparkle, not a filled circle.
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-2, 0);
      ctx.lineTo(2, 0);
      ctx.moveTo(0, -2);
      ctx.lineTo(0, 2);
      ctx.stroke();

      return sprite;
    });
  }

  private resize(): void {
    this.width = Math.max(1, window.innerWidth);
    this.height = Math.max(1, window.innerHeight);
    // Lower backing resolution reduces GPU fill cost on high-DPI screens.
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx?.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  private makeFlake(): Snowflake {
    const sprite = this.sprites[Math.floor(Math.random() * this.sprites.length)];
    const baseSize = sprite.width / 2;

    return {
      x: this.random(0, this.width),
      y: this.random(-this.height, 0),
      size: baseSize,
      vx: this.random(-0.3, 0.3),
      vy: this.random(1.65, 2.7),
      phase: this.random(0, Math.PI * 2),
      sway: this.random(0.5, 1.4),
      rotation: this.random(0, Math.PI * 2),
      spin: this.random(-0.003, 0.003),
      sprite,
    };
  }

  private initFlakes(): void {
    // Moderate density for a shop page; cap prevents excessive work on ultrawide screens.
    const count = Math.min(100, Math.max(50, Math.floor(this.width / 20)));
    this.flakes = Array.from({ length: count }, () => this.makeFlake());
  }

  private draw(): void {
    const ctx = this.ctx;
    if (!ctx) return;

    ctx.clearRect(0, 0, this.width, this.height);

    for (const flake of this.flakes) {
      flake.phase += 0.012 * flake.sway;
      flake.x += flake.vx + Math.sin(flake.phase) * 0.25;
      flake.y += flake.vy;
      flake.rotation += flake.spin;

      if (flake.y > this.height + 30) {
        flake.y = -30;
        flake.x = this.random(0, this.width);
      }
      if (flake.x > this.width + 30) flake.x = -30;
      if (flake.x < -30) flake.x = this.width + 30;

      const drawSize = flake.size;
      ctx.save();
      ctx.globalAlpha = 0.88;
      ctx.translate(flake.x, flake.y);
      ctx.rotate(flake.rotation);
      ctx.drawImage(
        flake.sprite,
        -drawSize / 2,
        -drawSize / 2,
        drawSize,
        drawSize,
      );
      ctx.restore();
    }
  }

  private animate = (timestamp: number): void => {
    if (this.destroyed || this.reduceMotion || document.hidden) {
      this.rafId = null;
      return;
    }

    if (timestamp - this.lastFrameTime >= this.frameInterval) {
      this.lastFrameTime = timestamp;
      this.draw();
    }

    this.rafId = requestAnimationFrame(this.animate);
  };

  private start(): void {
    if (this.rafId !== null || this.destroyed || this.reduceMotion) return;
    this.lastFrameTime = 0;
    this.rafId = requestAnimationFrame(this.animate);
  }

  private stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private clearCanvas(): void {
    this.ctx?.clearRect(0, 0, this.width, this.height);
  }
}
