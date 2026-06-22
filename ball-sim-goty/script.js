/*
  Ball Battle Argentina GOTY
  - Sin dependencias externas.
  - Física propia: masa, impulso, rebote, fricción, torque, armas con segmentos/tips.
  - Combate automático con poderes argentinos.
*/

(() => {
  const canvas = document.getElementById('battleCanvas');
  const ctx = canvas.getContext('2d');

  const ui = {
    selection: document.getElementById('selection'),
    gameArea: document.getElementById('gameArea'),
    player1: document.getElementById('player1'),
    player2: document.getElementById('player2'),
    cards: document.getElementById('cards'),
    mode: document.getElementById('modeSelect'),
    timeLimit: document.getElementById('timeLimit'),
    start: document.getElementById('startBtn'),
    restart: document.getElementById('restartBtn'),
    rematch: document.getElementById('rematchBtn'),
    leftHud: document.getElementById('leftHud'),
    rightHud: document.getElementById('rightHud'),
    timer: document.getElementById('timer'),
    result: document.getElementById('result'),
    winnerText: document.getElementById('winnerText'),
    finishReason: document.getElementById('finishReason'),
    statsGrid: document.getElementById('statsGrid')
  };

  const W = canvas.width;
  const H = canvas.height;
  const ARENA_PAD = 28;
  const FIXED_DT = 1 / 120;

  const characters = [
    {
      id: 'mate',
      name: 'Mate Supremo',
      color: '#49e58d',
      hp: 125,
      damage: 8,
      defense: 2.0,
      speed: 265,
      radius: 26,
      weapon: 'bombillaSpear',
      weaponName: 'Bombilla-lanza',
      power: 'Cebada Salvadora',
      description: 'Regenera vida. Cuando está al borde de perder, mete una cebada salvadora y acelera. Su bombilla se estira como lanza con física de jab.'
    },
    {
      id: 'asado',
      name: 'Asado Federal',
      color: '#ff594f',
      hp: 145,
      damage: 7,
      defense: 3.4,
      speed: 225,
      radius: 29,
      weapon: 'parrillaShield',
      weaponName: 'Parrilla-escudo',
      power: 'Humo de Parrilla',
      description: 'Tanquea golpes con una parrilla física. El humo quema cerca y la brasa genera empujones radiales.'
    },
    {
      id: 'gaucho',
      name: 'Gaucho de las Boleadoras',
      color: '#d69b5f',
      hp: 112,
      damage: 9,
      defense: 1.8,
      speed: 255,
      radius: 25,
      weapon: 'boleadoras',
      weaponName: 'Boleadoras triples',
      power: 'Enriedo Criollo',
      description: 'Tres piedras con cuerda giran con velocidad angular real. Si conectan, enlazan y ralentizan al rival.'
    },
    {
      id: 'tango',
      name: 'Tango Fantasma',
      color: '#b975ff',
      hp: 98,
      damage: 11,
      defense: 1.2,
      speed: 300,
      radius: 24,
      weapon: 'facon',
      weaponName: 'Facón de compadrito',
      power: 'Corte y Quebrada',
      description: 'Esquiva durante un instante, baja el daño recibido y ralentiza al rival. Su facón pega según torque y velocidad angular.'
    },
    {
      id: 'bondi',
      name: 'Bondi 60 Blindado',
      color: '#ffd33d',
      hp: 128,
      damage: 10,
      defense: 2.5,
      speed: 245,
      radius: 27,
      weapon: 'bumper',
      weaponName: 'Paragolpes SUBE',
      power: 'Bocinazo de Once',
      description: 'Carga en línea recta con gran masa. El paragolpes pega más fuerte cuanto mayor sea la velocidad relativa.'
    },
    {
      id: 'bombo',
      name: 'Bombo Tribuna',
      color: '#63d7ff',
      hp: 118,
      damage: 8,
      defense: 2.0,
      speed: 235,
      radius: 26,
      weapon: 'bomboShock',
      weaponName: 'Bombo legüero',
      power: 'Dale Campeón',
      description: 'Cada golpe de bombo genera ondas expansivas. Empuja, hace daño y corta cargas rivales.'
    }
  ];

  let state = null;
  let raf = null;
  let accumulator = 0;
  let lastFrame = 0;
  let rematchCache = null;

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const len = (x, y) => Math.hypot(x, y);
  const norm = (x, y) => {
    const m = Math.hypot(x, y) || 1;
    return { x: x / m, y: y / m };
  };
  const dot = (ax, ay, bx, by) => ax * bx + ay * by;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const mix = (a, b, t) => a + (b - a) * t;
  const angleLerp = (a, b, t) => {
    let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    return a + d * t;
  };
  const formatTime = (seconds) => {
    const s = Math.max(0, Math.floor(seconds));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  };

  function closestPointOnSegment(px, py, ax, ay, bx, by) {
    const abx = bx - ax;
    const aby = by - ay;
    const ab2 = abx * abx + aby * aby || 1;
    const t = clamp(((px - ax) * abx + (py - ay) * aby) / ab2, 0, 1);
    return { x: ax + abx * t, y: ay + aby * t, t };
  }

  function capsuleHitCircle(ax, ay, bx, by, thickness, circle) {
    const p = closestPointOnSegment(circle.x, circle.y, ax, ay, bx, by);
    const d = Math.hypot(circle.x - p.x, circle.y - p.y);
    return { hit: d <= circle.radius + thickness, point: p, distance: d };
  }

  class Particle {
    constructor(x, y, color, count = 1, power = 1) {
      this.items = [];
      for (let i = 0; i < count; i++) {
        const a = rand(0, Math.PI * 2);
        const s = rand(55, 240) * power;
        this.items.push({
          x, y,
          vx: Math.cos(a) * s,
          vy: Math.sin(a) * s,
          life: rand(.25, .8),
          maxLife: .8,
          size: rand(2, 5) * power,
          color
        });
      }
    }
    update(dt) {
      for (const p of this.items) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.985;
        p.vy *= 0.985;
        p.life -= dt;
      }
      this.items = this.items.filter(p => p.life > 0);
      return this.items.length > 0;
    }
    draw(ctx) {
      for (const p of this.items) {
        ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  class Ring {
    constructor(x, y, color, maxR, life = .5, width = 5) {
      this.x = x; this.y = y; this.color = color; this.r = 10; this.maxR = maxR; this.life = life; this.maxLife = life; this.width = width;
    }
    update(dt) {
      this.life -= dt;
      const t = 1 - this.life / this.maxLife;
      this.r = mix(10, this.maxR, t);
      return this.life > 0;
    }
    draw(ctx) {
      ctx.save();
      ctx.globalAlpha = clamp(this.life / this.maxLife, 0, 1);
      ctx.strokeStyle = this.color;
      ctx.lineWidth = this.width;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  class FloatText {
    constructor(x, y, text, color = '#fff', size = 18) {
      this.x = x; this.y = y; this.text = text; this.color = color; this.size = size; this.life = 1.05; this.maxLife = 1.05;
      this.vy = -42;
    }
    update(dt) {
      this.y += this.vy * dt;
      this.life -= dt;
      return this.life > 0;
    }
    draw(ctx) {
      ctx.save();
      ctx.globalAlpha = clamp(this.life / this.maxLife, 0, 1);
      ctx.font = `900 ${this.size}px Inter, Arial`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,.65)';
      ctx.strokeText(this.text, this.x, this.y);
      ctx.fillStyle = this.color;
      ctx.fillText(this.text, this.x, this.y);
      ctx.restore();
    }
  }

  class Weapon {
    constructor(owner) {
      this.owner = owner;
      this.angle = owner.side === 0 ? 0 : Math.PI;
      this.angularVelocity = 0;
      this.cooldowns = new Map();
    }
    getTarget(enemies) { return this.owner.nearestEnemy(enemies); }
    canHit(target, cd = .32) {
      const t = this.cooldowns.get(target.id) || 0;
      if (state.time - t < cd) return false;
      this.cooldowns.set(target.id, state.time);
      return true;
    }
    faceTarget(enemies, dt, stiffness = 12, damping = .72) {
      const t = this.getTarget(enemies);
      if (!t) return;
      const desired = Math.atan2(t.y - this.owner.y, t.x - this.owner.x);
      let diff = ((desired - this.angle + Math.PI) % (Math.PI * 2)) - Math.PI;
      this.angularVelocity += diff * stiffness * dt;
      this.angularVelocity *= Math.pow(damping, dt * 60);
      this.angle += this.angularVelocity * dt;
    }
    update() {}
    draw() {}
  }

  class FaconWeapon extends Weapon {
    constructor(owner) {
      super(owner);
      this.length = 92;
      this.thickness = 8;
      this.mass = 1.2;
      this.swingTimer = rand(.2, .8);
      this.swingDir = owner.side === 0 ? 1 : -1;
    }
    update(dt, enemies) {
      this.faceTarget(enemies, dt, 20, .82);
      this.swingTimer -= dt;
      if (this.swingTimer <= 0) {
        this.swingDir *= -1;
        this.angularVelocity += this.swingDir * rand(10, 15);
        this.swingTimer = rand(.55, .95);
      }
      const o = this.owner;
      const sx = o.x + Math.cos(this.angle) * (o.radius - 4);
      const sy = o.y + Math.sin(this.angle) * (o.radius - 4);
      const ex = o.x + Math.cos(this.angle) * (o.radius + this.length);
      const ey = o.y + Math.sin(this.angle) * (o.radius + this.length);
      for (const e of enemies) {
        const hit = capsuleHitCircle(sx, sy, ex, ey, this.thickness, e);
        if (hit.hit && this.canHit(e, .24)) {
          const tipSpeed = Math.abs(this.angularVelocity) * this.length + len(o.vx - e.vx, o.vy - e.vy) * .18;
          const dmg = 5 + tipSpeed * .045 + o.damage * .55;
          dealDamage(e, dmg, o, 'Facón');
          pushAwayFromPoint(e, hit.point.x, hit.point.y, 180 + tipSpeed * .7);
          o.stats.weaponHits++;
          spawnParticles(hit.point.x, hit.point.y, '#f9f1d0', 10, .8);
        }
      }
    }
    draw(ctx) {
      const o = this.owner;
      const sx = o.x + Math.cos(this.angle) * (o.radius - 2);
      const sy = o.y + Math.sin(this.angle) * (o.radius - 2);
      const ex = o.x + Math.cos(this.angle) * (o.radius + this.length);
      const ey = o.y + Math.sin(this.angle) * (o.radius + this.length);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#e8edf8';
      ctx.lineWidth = this.thickness;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.strokeStyle = '#24242d';
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(o.x + Math.cos(this.angle + Math.PI / 2) * 8, o.y + Math.sin(this.angle + Math.PI / 2) * 8);
      ctx.lineTo(o.x + Math.cos(this.angle - Math.PI / 2) * 8, o.y + Math.sin(this.angle - Math.PI / 2) * 8);
      ctx.stroke();
      ctx.restore();
    }
  }

  class BombillaSpear extends Weapon {
    constructor(owner) {
      super(owner);
      this.base = 68;
      this.extra = 54;
      this.phase = rand(0, 1);
      this.jabCooldown = rand(.4, .9);
      this.prevLength = this.base;
    }
    update(dt, enemies) {
      this.faceTarget(enemies, dt, 18, .8);
      this.jabCooldown -= dt;
      if (this.jabCooldown <= 0) {
        this.phase = 0.0001;
        this.jabCooldown = rand(.75, 1.15);
      }
      if (this.phase > 0 && this.phase < 1) this.phase += dt * 3.8;
      if (this.phase >= 1) this.phase = 0;
      const jab = this.phase > 0 ? Math.sin(this.phase * Math.PI) : 0;
      const lengthNow = this.base + this.extra * jab;
      const extensionVel = Math.abs(lengthNow - this.prevLength) / Math.max(dt, .001);
      this.prevLength = lengthNow;
      const o = this.owner;
      const sx = o.x + Math.cos(this.angle) * (o.radius - 4);
      const sy = o.y + Math.sin(this.angle) * (o.radius - 4);
      const ex = o.x + Math.cos(this.angle) * (o.radius + lengthNow);
      const ey = o.y + Math.sin(this.angle) * (o.radius + lengthNow);
      for (const e of enemies) {
        const hit = capsuleHitCircle(sx, sy, ex, ey, 6, e);
        if (hit.hit && this.canHit(e, .28)) {
          const rel = len(o.vx - e.vx, o.vy - e.vy);
          const dmg = 4 + extensionVel * .035 + rel * .012 + o.damage * .45;
          dealDamage(e, dmg, o, 'Bombilla');
          pushInDirection(e, Math.cos(this.angle), Math.sin(this.angle), 240 + extensionVel * .55);
          o.stats.weaponHits++;
          spawnParticles(hit.point.x, hit.point.y, '#b6ff8a', 12, .8);
        }
      }
    }
    draw(ctx) {
      const o = this.owner;
      const lengthNow = this.prevLength;
      const sx = o.x + Math.cos(this.angle) * (o.radius - 3);
      const sy = o.y + Math.sin(this.angle) * (o.radius - 3);
      const ex = o.x + Math.cos(this.angle) * (o.radius + lengthNow);
      const ey = o.y + Math.sin(this.angle) * (o.radius + lengthNow);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#c8ffd8';
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.fillStyle = '#d8ffe5';
      ctx.beginPath(); ctx.arc(ex, ey, 6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  class BoleadorasWeapon extends Weapon {
    constructor(owner) {
      super(owner);
      this.cord = 92;
      this.tipRadius = 11;
      this.angularVelocity = owner.side === 0 ? 5.8 : -5.8;
      this.spinBoost = 0;
      this.tips = [0, Math.PI * 2 / 3, Math.PI * 4 / 3];
    }
    update(dt, enemies) {
      const target = this.getTarget(enemies);
      if (target) {
        const desired = Math.atan2(target.y - this.owner.y, target.x - this.owner.x);
        let diff = ((desired - this.angle + Math.PI) % (Math.PI * 2)) - Math.PI;
        this.angularVelocity += diff * 2.2 * dt;
      }
      this.angularVelocity *= Math.pow(.995, dt * 60);
      this.angularVelocity = clamp(this.angularVelocity, -9.5, 9.5);
      this.angle += this.angularVelocity * dt;
      const o = this.owner;
      for (const e of enemies) {
        for (let i = 0; i < 3; i++) {
          const a = this.angle + this.tips[i];
          const tx = o.x + Math.cos(a) * this.cord;
          const ty = o.y + Math.sin(a) * this.cord;
          const d = Math.hypot(e.x - tx, e.y - ty);
          if (d <= e.radius + this.tipRadius && this.canHit(e, .32)) {
            const tangentialSpeed = Math.abs(this.angularVelocity) * this.cord;
            const dmg = 5 + tangentialSpeed * .035 + o.damage * .45;
            dealDamage(e, dmg, o, 'Boleadoras');
            e.slowTimer = Math.max(e.slowTimer, 1.35);
            e.slowFactor = Math.min(e.slowFactor, .48);
            e.entangled = .7;
            pushAwayFromPoint(e, tx, ty, 230 + tangentialSpeed * .55);
            o.stats.weaponHits++;
            o.stats.powerHits++;
            spawnText(e.x, e.y - 36, '¡enriedo criollo!', '#ffd3a0', 16);
            spawnParticles(tx, ty, '#ffd3a0', 12, .75);
            break;
          }
        }
      }
    }
    draw(ctx) {
      const o = this.owner;
      ctx.save();
      for (let i = 0; i < 3; i++) {
        const a = this.angle + this.tips[i];
        const tx = o.x + Math.cos(a) * this.cord;
        const ty = o.y + Math.sin(a) * this.cord;
        ctx.strokeStyle = 'rgba(255, 220, 170, .65)';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(tx, ty); ctx.stroke();
        ctx.fillStyle = '#c28d58';
        ctx.beginPath(); ctx.arc(tx, ty, this.tipRadius, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#5a3823';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  class ParrillaShield extends Weapon {
    constructor(owner) {
      super(owner);
      this.w = 84;
      this.h = 45;
      this.pushCd = 0;
    }
    update(dt, enemies) {
      this.faceTarget(enemies, dt, 16, .78);
      const o = this.owner;
      const nx = Math.cos(this.angle), ny = Math.sin(this.angle);
      const cx = o.x + nx * (o.radius + 34);
      const cy = o.y + ny * (o.radius + 34);
      const tx = -ny, ty = nx;
      for (const e of enemies) {
        const localX = (e.x - cx) * nx + (e.y - cy) * ny;
        const localY = (e.x - cx) * tx + (e.y - cy) * ty;
        if (Math.abs(localY) < this.w / 2 + e.radius && Math.abs(localX) < this.h / 2 + e.radius && this.canHit(e, .34)) {
          const rel = len(o.vx - e.vx, o.vy - e.vy);
          const dmg = 3.5 + rel * .018;
          dealDamage(e, dmg, o, 'Parrilla');
          pushInDirection(e, nx, ny, 320 + rel * .9);
          o.stats.weaponHits++;
          spawnParticles(e.x, e.y, '#ff9b67', 10, .75);
        }
      }
    }
    draw(ctx) {
      const o = this.owner;
      ctx.save();
      const nx = Math.cos(this.angle), ny = Math.sin(this.angle);
      const cx = o.x + nx * (o.radius + 34);
      const cy = o.y + ny * (o.radius + 34);
      ctx.translate(cx, cy);
      ctx.rotate(this.angle);
      ctx.fillStyle = '#2b2e34';
      ctx.strokeStyle = '#ff704d';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.roundRect(-this.h / 2, -this.w / 2, this.h, this.w, 8); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.38)';
      ctx.lineWidth = 2;
      for (let y = -this.w / 2 + 10; y < this.w / 2; y += 10) {
        ctx.beginPath(); ctx.moveTo(-this.h / 2 + 5, y); ctx.lineTo(this.h / 2 - 5, y); ctx.stroke();
      }
      ctx.restore();
    }
  }

  class BumperWeapon extends Weapon {
    constructor(owner) {
      super(owner);
      this.w = 86;
      this.h = 22;
    }
    update(dt, enemies) {
      this.faceTarget(enemies, dt, 10, .72);
      const o = this.owner;
      const nx = Math.cos(this.angle), ny = Math.sin(this.angle);
      const cx = o.x + nx * (o.radius + 26);
      const cy = o.y + ny * (o.radius + 26);
      const tx = -ny, ty = nx;
      for (const e of enemies) {
        const localX = (e.x - cx) * nx + (e.y - cy) * ny;
        const localY = (e.x - cx) * tx + (e.y - cy) * ty;
        if (Math.abs(localY) < this.w / 2 + e.radius && Math.abs(localX) < this.h / 2 + e.radius && this.canHit(e, .28)) {
          const relForward = Math.max(0, dot(o.vx - e.vx, o.vy - e.vy, nx, ny));
          const chargeMult = o.chargeTimer > 0 ? 1.8 : 1;
          const dmg = (5 + relForward * .035 + o.damage * .55) * chargeMult;
          dealDamage(e, dmg, o, 'Paragolpes');
          pushInDirection(e, nx, ny, 520 + relForward * 1.2);
          o.stats.weaponHits++;
          spawnParticles(e.x, e.y, '#fff09a', 16, 1.05);
        }
      }
    }
    draw(ctx) {
      const o = this.owner;
      const nx = Math.cos(this.angle), ny = Math.sin(this.angle);
      const cx = o.x + nx * (o.radius + 26);
      const cy = o.y + ny * (o.radius + 26);
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(this.angle);
      ctx.fillStyle = o.chargeTimer > 0 ? '#fff08a' : '#d6d6d6';
      ctx.strokeStyle = '#292929';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.roundRect(-this.h / 2, -this.w / 2, this.h, this.w, 8); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,.42)';
      ctx.beginPath(); ctx.moveTo(-2, -this.w / 2 + 7); ctx.lineTo(-2, this.w / 2 - 7); ctx.stroke();
      ctx.restore();
    }
  }

  class BomboShock extends Weapon {
    constructor(owner) {
      super(owner);
      this.beat = rand(.6, 1.2);
      this.radius = 58;
    }
    update(dt, enemies) {
      this.faceTarget(enemies, dt, 8, .8);
      this.beat -= dt;
      if (this.beat <= 0) {
        this.beat = rand(1.1, 1.55);
        shockwave(this.owner, 205, 12, '#8ce9ff', '¡dale campeón!');
      }
      const o = this.owner;
      for (const e of enemies) {
        if (dist(o, e) < this.radius + e.radius && this.canHit(e, .5)) {
          const rel = len(o.vx - e.vx, o.vy - e.vy);
          dealDamage(e, 4 + rel * .02, o, 'Bombo');
          pushAwayFromPoint(e, o.x, o.y, 300);
          o.stats.weaponHits++;
        }
      }
    }
    draw(ctx) {
      const o = this.owner;
      ctx.save();
      ctx.strokeStyle = '#d5fbff';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(o.x, o.y, this.radius, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([7, 7]);
      ctx.strokeStyle = 'rgba(99, 215, 255, .45)';
      ctx.beginPath(); ctx.arc(o.x, o.y, this.radius + 10, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  }

  function makeWeapon(owner, type) {
    if (type === 'facon') return new FaconWeapon(owner);
    if (type === 'bombillaSpear') return new BombillaSpear(owner);
    if (type === 'boleadoras') return new BoleadorasWeapon(owner);
    if (type === 'parrillaShield') return new ParrillaShield(owner);
    if (type === 'bumper') return new BumperWeapon(owner);
    if (type === 'bomboShock') return new BomboShock(owner);
    return new Weapon(owner);
  }

  class Ball {
    constructor(cfg, side) {
      this.id = cryptoSafeId();
      this.cfg = cfg;
      this.side = side;
      this.name = cfg.name;
      this.color = cfg.color;
      this.x = side === 0 ? rand(100, 220) : rand(W - 220, W - 100);
      this.y = rand(145, H - 145);
      this.radius = cfg.radius;
      this.mass = cfg.radius * cfg.radius * .09;
      this.hp = cfg.hp;
      this.maxHp = cfg.hp;
      this.baseDamage = cfg.damage;
      this.defense = cfg.defense;
      this.baseSpeed = cfg.speed;
      const a = side === 0 ? rand(-.4, .4) : Math.PI + rand(-.4, .4);
      this.vx = Math.cos(a) * this.baseSpeed * .65;
      this.vy = Math.sin(a) * this.baseSpeed * .65;
      this.slowFactor = 1;
      this.slowTimer = 0;
      this.entangled = 0;
      this.phaseTimer = 0;
      this.invuln = 0;
      this.chargeTimer = 0;
      this.powerCd = rand(.6, 1.5);
      this.hitFlash = 0;
      this.weapon = makeWeapon(this, cfg.weapon);
      this.stats = {
        damageDealt: 0,
        damageTaken: 0,
        bodyHits: 0,
        weaponHits: 0,
        powerHits: 0,
        maxSpeed: 0,
        healed: 0,
        blocked: 0
      };
    }

    nearestEnemy(enemies) {
      let best = null, bd = Infinity;
      for (const e of enemies) {
        if (e.hp <= 0) continue;
        const d = dist(this, e);
        if (d < bd) { best = e; bd = d; }
      }
      return best;
    }

    update(dt, enemies) {
      this.updateTimers(dt);
      this.applyBrain(dt, enemies);
      this.applyPower(dt, enemies);
      this.integrate(dt);
      this.weapon.update(dt, enemies);
      this.stats.maxSpeed = Math.max(this.stats.maxSpeed, len(this.vx, this.vy));
    }

    updateTimers(dt) {
      this.powerCd -= dt;
      this.hitFlash = Math.max(0, this.hitFlash - dt);
      this.invuln = Math.max(0, this.invuln - dt);
      this.phaseTimer = Math.max(0, this.phaseTimer - dt);
      this.chargeTimer = Math.max(0, this.chargeTimer - dt);
      this.entangled = Math.max(0, this.entangled - dt);
      if (this.slowTimer > 0) {
        this.slowTimer -= dt;
        if (this.slowTimer <= 0) this.slowFactor = 1;
      }
    }

    applyBrain(dt, enemies) {
      const target = this.nearestEnemy(enemies);
      if (!target) return;
      const dx = target.x - this.x;
      const dy = target.y - this.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      const nx = dx / d;
      const ny = dy / d;
      const px = -ny;
      const py = nx;

      const preferred = weaponPreferredRange(this.cfg.weapon);
      let approach = 1;
      if (d < preferred * .72) approach = -0.45;
      if (d > preferred * 1.45) approach = 1.25;

      const orbit = this.side === 0 ? .22 : -.22;
      let thrust = this.baseSpeed * this.mass * 6.2;
      if (this.cfg.id === 'bondi' && this.chargeTimer > 0) thrust *= 2.5;
      if (this.cfg.id === 'mate' && this.hp < this.maxHp * .42) thrust *= 1.3;
      if (this.entangled > 0) thrust *= .55;

      this.vx += ((nx * approach + px * orbit) * thrust / this.mass) * dt;
      this.vy += ((ny * approach + py * orbit) * thrust / this.mass) * dt;

      const maxSpeed = this.baseSpeed * (this.chargeTimer > 0 ? 2.1 : 1.08) * this.slowFactor;
      const s = len(this.vx, this.vy);
      if (s > maxSpeed) {
        this.vx = this.vx / s * maxSpeed;
        this.vy = this.vy / s * maxSpeed;
      }
    }

    applyPower(dt, enemies) {
      const target = this.nearestEnemy(enemies);
      if (this.cfg.id === 'mate') {
        const rate = this.hp < this.maxHp * .4 ? 6.8 : 2.8;
        const before = this.hp;
        this.hp = Math.min(this.maxHp, this.hp + rate * dt);
        this.stats.healed += this.hp - before;
        if (this.powerCd <= 0 && this.hp < this.maxHp * .34) {
          const gain = Math.min(this.maxHp - this.hp, 26);
          this.hp += gain;
          this.stats.healed += gain;
          this.powerCd = 7.5;
          spawnText(this.x, this.y - 45, '¡CEBADA SALVADORA!', '#baffcb', 20);
          spawnRing(this.x, this.y, '#49e58d', 130, .75, 6);
        }
      }

      if (this.cfg.id === 'asado') {
        for (const e of enemies) {
          const d = dist(this, e);
          if (d < 155) {
            dealDamage(e, 5.2 * dt, this, 'Humo');
          }
        }
        if (this.powerCd <= 0) {
          this.powerCd = 4.6;
          spawnText(this.x, this.y - 48, '¡HUMO DE PARRILLA!', '#ffb48a', 19);
          shockwave(this, 175, 7, '#ff815e', null, .55);
        }
      }

      if (this.cfg.id === 'tango') {
        if (this.powerCd <= 0 && target && dist(this, target) < 235) {
          this.phaseTimer = .72;
          this.invuln = .72;
          this.powerCd = 4.8;
          target.slowTimer = Math.max(target.slowTimer, 1.15);
          target.slowFactor = Math.min(target.slowFactor, .45);
          this.stats.powerHits++;
          spawnText(this.x, this.y - 45, 'corte y quebrada', '#e0c0ff', 19);
          spawnRing(this.x, this.y, '#b975ff', 118, .65, 5);
        }
      }

      if (this.cfg.id === 'bondi') {
        if (this.powerCd <= 0 && target) {
          const n = norm(target.x - this.x, target.y - this.y);
          this.vx += n.x * 620;
          this.vy += n.y * 620;
          this.chargeTimer = .95;
          this.powerCd = 4.2;
          this.stats.powerHits++;
          spawnText(this.x, this.y - 48, '¡Bocinazo!', '#fff09a', 22);
          spawnRing(this.x, this.y, '#ffd33d', 105, .48, 5);
        }
      }

      if (this.cfg.id === 'gaucho') {
        if (this.powerCd <= 0 && target) {
          this.weapon.angularVelocity += (this.side === 0 ? 1 : -1) * 6.5;
          this.powerCd = 3.8;
          spawnText(this.x, this.y - 46, '¡revoleo!', '#ffd3a0', 19);
        }
      }

      if (this.cfg.id === 'bombo') {
        // La onda principal está en el arma, este poder suma mini-vibración defensiva.
        if (this.powerCd <= 0) {
          this.powerCd = 5.8;
          this.defensivePulse(enemies);
        }
      }
    }

    defensivePulse(enemies) {
      spawnRing(this.x, this.y, '#63d7ff', 150, .5, 4);
      for (const e of enemies) {
        if (dist(this, e) < 150) pushAwayFromPoint(e, this.x, this.y, 220);
      }
    }

    integrate(dt) {
      const friction = this.entangled > 0 ? .965 : .988;
      this.vx *= Math.pow(friction, dt * 60);
      this.vy *= Math.pow(friction, dt * 60);
      const sf = this.slowFactor;
      this.x += this.vx * dt * sf;
      this.y += this.vy * dt * sf;

      const bounce = .86;
      if (this.x - this.radius < ARENA_PAD) {
        this.x = ARENA_PAD + this.radius;
        this.vx = Math.abs(this.vx) * bounce;
      }
      if (this.x + this.radius > W - ARENA_PAD) {
        this.x = W - ARENA_PAD - this.radius;
        this.vx = -Math.abs(this.vx) * bounce;
      }
      if (this.y - this.radius < ARENA_PAD) {
        this.y = ARENA_PAD + this.radius;
        this.vy = Math.abs(this.vy) * bounce;
      }
      if (this.y + this.radius > H - ARENA_PAD) {
        this.y = H - ARENA_PAD - this.radius;
        this.vy = -Math.abs(this.vy) * bounce;
      }
    }

    draw(ctx) {
      const phaseAlpha = this.phaseTimer > 0 ? .43 : 1;
      ctx.save();
      ctx.globalAlpha = phaseAlpha;
      if (this.chargeTimer > 0) {
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 4;
        ctx.globalAlpha = .35;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius + 12 + Math.sin(state.time * 35) * 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = phaseAlpha;
      }
      if (this.entangled > 0) {
        ctx.strokeStyle = '#ffd3a0';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius + 8, 0, Math.PI * 2);
        ctx.stroke();
      }
      const grd = ctx.createRadialGradient(this.x - this.radius * .35, this.y - this.radius * .45, 3, this.x, this.y, this.radius * 1.25);
      grd.addColorStop(0, '#ffffff');
      grd.addColorStop(.16, this.color);
      grd.addColorStop(1, '#111827');
      ctx.fillStyle = this.hitFlash > 0 ? '#fff' : grd;
      ctx.shadowColor = this.color;
      ctx.shadowBlur = 20;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,.45)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
  }

  function weaponPreferredRange(type) {
    if (type === 'boleadoras') return 150;
    if (type === 'bombillaSpear') return 125;
    if (type === 'facon') return 110;
    if (type === 'parrillaShield') return 96;
    if (type === 'bumper') return 105;
    if (type === 'bomboShock') return 122;
    return 120;
  }

  function cryptoSafeId() {
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

  function spawnParticles(x, y, color, count = 8, power = 1) { state.effects.push(new Particle(x, y, color, count, power)); }
  function spawnRing(x, y, color, maxR, life, width) { state.effects.push(new Ring(x, y, color, maxR, life, width)); }
  function spawnText(x, y, text, color, size) { state.texts.push(new FloatText(x, y, text, color, size)); }

  function pushInDirection(ball, nx, ny, amount) {
    ball.vx += (nx * amount) / Math.max(1, ball.mass * .18);
    ball.vy += (ny * amount) / Math.max(1, ball.mass * .18);
  }

  function pushAwayFromPoint(ball, px, py, amount) {
    const n = norm(ball.x - px, ball.y - py);
    pushInDirection(ball, n.x, n.y, amount);
  }

  function dealDamage(target, raw, attacker, source) {
    if (!target || target.hp <= 0) return 0;
    let blocked = 0;
    let dmg = raw;
    if (target.cfg.weapon === 'parrillaShield') {
      dmg *= .74;
      blocked += raw * .26;
    }
    if (target.phaseTimer > 0 || target.invuln > 0) {
      dmg *= .25;
      blocked += raw * .75;
    }
    dmg = Math.max(.05, dmg - target.defense * .22);
    target.hp = Math.max(0, target.hp - dmg);
    target.stats.damageTaken += dmg;
    target.stats.blocked += blocked;
    target.hitFlash = .08;
    if (attacker) {
      attacker.stats.damageDealt += dmg;
      if (source !== 'Humo') spawnText(target.x, target.y - target.radius - 10, `-${dmg.toFixed(0)}`, '#ff8ba1', 15);
    }
    return dmg;
  }

  function shockwave(owner, radius, damage, color, label, forceMult = 1) {
    spawnRing(owner.x, owner.y, color, radius, .62, 7);
    if (label) spawnText(owner.x, owner.y - 54, label, color, 20);
    for (const b of state.balls) {
      if (b === owner || b.hp <= 0) continue;
      const d = dist(owner, b);
      if (d < radius) {
        const power = 1 - d / radius;
        dealDamage(b, damage * power, owner, 'Shockwave');
        pushAwayFromPoint(b, owner.x, owner.y, (560 * power + 120) * forceMult);
        owner.stats.powerHits++;
      }
    }
  }

  function resolveBallCollision(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || .001;
    const minD = a.radius + b.radius;
    if (d >= minD) return;

    const nx = dx / d;
    const ny = dy / d;
    const overlap = minD - d;
    const invA = 1 / a.mass;
    const invB = 1 / b.mass;
    const invSum = invA + invB;

    a.x -= nx * overlap * (invA / invSum) * .92;
    a.y -= ny * overlap * (invA / invSum) * .92;
    b.x += nx * overlap * (invB / invSum) * .92;
    b.y += ny * overlap * (invB / invSum) * .92;

    const rvx = b.vx - a.vx;
    const rvy = b.vy - a.vy;
    const velAlongNormal = rvx * nx + rvy * ny;
    if (velAlongNormal > 0) return;

    const restitution = .82;
    const j = -(1 + restitution) * velAlongNormal / invSum;
    const impulseX = j * nx;
    const impulseY = j * ny;
    a.vx -= impulseX * invA;
    a.vy -= impulseY * invA;
    b.vx += impulseX * invB;
    b.vy += impulseY * invB;

    const key = a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`;
    const last = state.collisionCd.get(key) || -99;
    if (state.time - last > .26) {
      state.collisionCd.set(key, state.time);
      const impact = Math.abs(j) * .018;
      const dmgA = Math.max(1, b.baseDamage * .42 + impact - a.defense * .25);
      const dmgB = Math.max(1, a.baseDamage * .42 + impact - b.defense * .25);
      dealDamage(a, dmgA, b, 'Choque');
      dealDamage(b, dmgB, a, 'Choque');
      a.stats.bodyHits++;
      b.stats.bodyHits++;
      spawnParticles((a.x + b.x) / 2, (a.y + b.y) / 2, '#ffffff', 16, .9);
    }
  }

  function populateMenu() {
    ui.player1.innerHTML = '';
    ui.player2.innerHTML = '';
    for (const ch of characters) {
      const label = `${ch.name} — ${ch.weaponName}`;
      ui.player1.add(new Option(label, ch.id));
      ui.player2.add(new Option(label, ch.id));
    }
    ui.player1.value = 'mate';
    ui.player2.value = 'gaucho';
    updateCards();
  }

  function updateCards() {
    const a = characters.find(c => c.id === ui.player1.value);
    const b = characters.find(c => c.id === ui.player2.value);
    ui.cards.innerHTML = [a, b].map((ch, i) => `
      <article class="char-card">
        <div class="char-title"><span class="char-dot" style="background:${ch.color}; color:${ch.color}"></span>J${i + 1}: ${ch.name}</div>
        <p>${ch.description}</p>
        <div class="char-meta">
          <span class="tag">Arma: ${ch.weaponName}</span>
          <span class="tag">Poder: ${ch.power}</span>
          <span class="tag">HP ${ch.hp}</span>
          <span class="tag">Vel ${Math.round(ch.speed)}</span>
        </div>
      </article>
    `).join('');
  }

  function startGame(isRematch = false) {
    const p1 = characters.find(c => c.id === (isRematch && rematchCache ? rematchCache.p1 : ui.player1.value));
    const p2 = characters.find(c => c.id === (isRematch && rematchCache ? rematchCache.p2 : ui.player2.value));
    const mode = isRematch && rematchCache ? rematchCache.mode : ui.mode.value;
    const limit = +(isRematch && rematchCache ? rematchCache.limit : ui.timeLimit.value);
    rematchCache = { p1: p1.id, p2: p2.id, mode, limit };

    state = {
      balls: [new Ball(p1, 0), new Ball(p2, 1)],
      effects: [],
      texts: [],
      collisionCd: new Map(),
      time: 0,
      timeLimit: limit,
      mode,
      finished: false,
      finishReason: '',
      screenShake: 0
    };

    if (mode === 'chaos') {
      for (const b of state.balls) {
        b.hp *= 1.12;
        b.maxHp = b.hp;
        b.baseSpeed *= 1.12;
      }
    }

    ui.selection.classList.add('hidden');
    ui.gameArea.classList.remove('hidden');
    ui.result.classList.add('hidden');
    accumulator = 0;
    lastFrame = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
  }

  function loop(t) {
    if (!state || state.finished) return;
    const frame = Math.min(.045, (t - lastFrame) / 1000);
    lastFrame = t;
    accumulator += frame;
    while (accumulator >= FIXED_DT) {
      update(FIXED_DT);
      accumulator -= FIXED_DT;
    }
    draw();
    raf = requestAnimationFrame(loop);
  }

  function update(dt) {
    state.time += dt;
    const alive = state.balls.filter(b => b.hp > 0);
    for (const b of alive) {
      const enemies = alive.filter(e => e !== b);
      b.update(dt, enemies);
    }
    // Resolver colisiones varias veces: mejora estabilidad a alta velocidad.
    for (let k = 0; k < 2; k++) {
      for (let i = 0; i < alive.length; i++) {
        for (let j = i + 1; j < alive.length; j++) resolveBallCollision(alive[i], alive[j]);
      }
    }
    state.effects = state.effects.filter(e => e.update(dt));
    state.texts = state.texts.filter(t => t.update(dt));
    state.screenShake = Math.max(0, state.screenShake - dt * 22);

    updateHud();
    const living = state.balls.filter(b => b.hp > 0);
    if (living.length <= 1) finish(living[0] || null, 'KO definitivo');
    else if (state.time >= state.timeLimit) {
      const winner = [...state.balls].sort((a, b) => (b.hp / b.maxHp) - (a.hp / a.maxHp))[0];
      finish(winner, 'Victoria por supervivencia al límite de tiempo');
    }
  }

  function updateHud() {
    ui.timer.textContent = formatTime(state.timeLimit - state.time);
    const [a, b] = state.balls;
    ui.leftHud.innerHTML = hudHTML(a);
    ui.rightHud.innerHTML = hudHTML(b);
  }
  function hudHTML(b) {
    const hp = clamp(b.hp / b.maxHp, 0, 1) * 100;
    return `<div class="hud-name" style="color:${b.color}">${b.name}</div>
      <div class="hud-weapon">${b.cfg.weaponName} · ${b.cfg.power}</div>
      <div class="hp-track"><div class="hp-fill" style="width:${hp}%"></div></div>`;
  }

  function draw() {
    ctx.save();
    if (state.screenShake > 0) ctx.translate(rand(-state.screenShake, state.screenShake), rand(-state.screenShake, state.screenShake));
    drawArena();
    // Weapons bajo/arriba del cuerpo según tipo
    for (const b of state.balls) if (b.hp > 0 && b.cfg.weapon !== 'facon' && b.cfg.weapon !== 'bombillaSpear') b.weapon.draw(ctx);
    for (const b of state.balls) if (b.hp > 0) b.draw(ctx);
    for (const b of state.balls) if (b.hp > 0 && (b.cfg.weapon === 'facon' || b.cfg.weapon === 'bombillaSpear')) b.weapon.draw(ctx);
    for (const e of state.effects) e.draw(ctx);
    for (const t of state.texts) t.draw(ctx);
    ctx.restore();
  }

  function drawArena() {
    const grd = ctx.createLinearGradient(0, 0, W, H);
    grd.addColorStop(0, '#0c1325');
    grd.addColorStop(.5, '#10182a');
    grd.addColorStop(1, '#090d18');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,.045)';
    ctx.lineWidth = 1;
    for (let x = 40; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 40; y < H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    ctx.restore();

    ctx.strokeStyle = 'rgba(115,255,186,.34)';
    ctx.lineWidth = 4;
    ctx.strokeRect(ARENA_PAD, ARENA_PAD, W - ARENA_PAD * 2, H - ARENA_PAD * 2);
    ctx.strokeStyle = 'rgba(255,255,255,.1)';
    ctx.lineWidth = 1;
    ctx.strokeRect(ARENA_PAD + 8, ARENA_PAD + 8, W - ARENA_PAD * 2 - 16, H - ARENA_PAD * 2 - 16);

    ctx.fillStyle = 'rgba(255,255,255,.035)';
    ctx.font = '900 84px Inter, Arial';
    ctx.textAlign = 'center';
    ctx.fillText('ARG', W / 2, H / 2 + 28);
  }

  function finish(winner, reason) {
    if (state.finished) return;
    state.finished = true;
    cancelAnimationFrame(raf);
    state.finishReason = reason;
    if (winner) {
      spawnRing(winner.x, winner.y, winner.color, 340, 1.2, 9);
      spawnParticles(winner.x, winner.y, winner.color, 90, 1.25);
    }
    draw();

    const loser = state.balls.find(b => b !== winner);
    const title = winner ? `${winner.name} CAMPEÓN` : 'EMPATE TÉCNICO';
    ui.winnerText.textContent = title;
    ui.finishReason.textContent = reason;
    const totalTime = formatTime(state.time);
    const w = winner || state.balls[0];
    const l = loser || state.balls[1];
    const mvpScore = Math.round(w.stats.damageDealt + w.stats.weaponHits * 18 + w.stats.powerHits * 20 + w.stats.blocked * .35 + w.stats.healed * .45);
    ui.statsGrid.innerHTML = `
      <div class="stat-box"><div class="stat-value">${totalTime}</div><div class="stat-label">Duración</div></div>
      <div class="stat-box"><div class="stat-value">${w.stats.damageDealt.toFixed(0)}</div><div class="stat-label">Daño del ganador</div></div>
      <div class="stat-box"><div class="stat-value">${w.stats.weaponHits}</div><div class="stat-label">Impactos de arma</div></div>
      <div class="stat-box"><div class="stat-value">${w.stats.powerHits}</div><div class="stat-label">Poderes conectados</div></div>
      <div class="stat-box"><div class="stat-value">${w.stats.blocked.toFixed(0)}</div><div class="stat-label">Daño bloqueado</div></div>
      <div class="stat-box"><div class="stat-value">${w.stats.healed.toFixed(0)}</div><div class="stat-label">Vida recuperada</div></div>
      <div class="stat-box"><div class="stat-value">${Math.round(w.stats.maxSpeed)}</div><div class="stat-label">Velocidad máxima</div></div>
      <div class="stat-box"><div class="stat-value">${mvpScore}</div><div class="stat-label">Índice GOTY</div></div>
    `;
    if (l && l.hp <= 0) ui.finishReason.textContent += ` · ${l.name} quedó fuera de combate.`;
    setTimeout(() => ui.result.classList.remove('hidden'), 550);
  }

  ui.player1.addEventListener('change', updateCards);
  ui.player2.addEventListener('change', updateCards);
  ui.start.addEventListener('click', () => startGame(false));
  ui.restart.addEventListener('click', () => {
    ui.result.classList.add('hidden');
    ui.gameArea.classList.add('hidden');
    ui.selection.classList.remove('hidden');
    cancelAnimationFrame(raf);
  });
  ui.rematch.addEventListener('click', () => startGame(true));

  populateMenu();
})();
