/* 8 Ball & 9 Ball Pool — GamePigeon style with ghost-ball aiming lines, cue stick & power slider */
(function (A) {
  const { U, Sound } = A;

  const COLORS = {
    cue: '#ffffff',
    1: '#ffd166', 2: '#3d8bff', 3: '#ff5d6c', 4: '#a855f7',
    5: '#ff9f43', 6: '#2ec4b6', 7: '#9333ea', 8: '#1b1b22',
    9: '#ffd166', 10: '#3d8bff', 11: '#ff5d6c', 12: '#a855f7',
    13: '#ff9f43', 14: '#2ec4b6', 15: '#9333ea'
  };

  class PoolGame extends A.Game {
    init() {
      this.variant = (this.opts && (this.opts.variant || this.opts.gameId)) || this.variant || '8ball';
      this.W = 420;
      this.H = 760;

      // Table area (portrait orientation, pool table viewed from above)
      // tw: 296, tx: 74 leaves 74px on left so power bar has plenty of room
      this.tw = 296;
      this.th = 570;
      this.tx = 74;
      this.ty = (this.H - this.th) / 2 + 10;
      this.r = 9.5; // ball radius

      // Pockets (6 pockets with authentic mouth positioning)
      const pr = 19;
      const x0 = this.tx, x1 = this.tx + this.tw;
      const y0 = this.ty, ym = this.ty + this.th / 2, y1 = this.ty + this.th;
      this.pockets = [
        { id: 0, x: x0 + 8, y: y0 + 8, r: pr },
        { id: 1, x: x1 - 8, y: y0 + 8, r: pr },
        { id: 2, x: x0 + 2, y: ym,     r: pr - 1 },
        { id: 3, x: x1 - 2, y: ym,     r: pr - 1 },
        { id: 4, x: x0 + 8, y: y1 - 8, r: pr },
        { id: 5, x: x1 - 8, y: y1 - 8, r: pr }
      ];

      // Table play bounds (cushion inner edges)
      this.cushion = 18;
      this.minX = this.tx + this.cushion + this.r;
      this.maxX = this.tx + this.tw - this.cushion - this.r;
      this.minY = this.ty + this.cushion + this.r;
      this.maxY = this.ty + this.th - this.cushion - this.r;

      // Game state
      this.balls = [];
      this.sunk = [[], []];
      this.groups = [null, null]; // 'solids' | 'stripes'
      this.score = [0, 0];
      this.turn = (this.opts && this.opts.firstTurn != null) ? this.opts.firstTurn : 0;
      this.aimAngle = -Math.PI / 2; // aiming upward initially
      this.power = 0;
      this.aiming = true;
      this.draggingPower = false;
      this.draggingAim = false;
      this.ballInHand = false;
      this.moving = false;
      this.firstContact = null;
      this.pocketedThisShot = [];
      this.scratch = false;
      this.isBreakShot = true;

      // Cue ball spin / English (GamePigeon style)
      this.cueSpin = { x: 0, y: 0 };
      this.activeSpin = { x: 0, y: 0 };
      this.spinModalOpen = false;
      this.draggingSpin = false;
      this.draggingCueBall = false;
      this.spinWidget = { x: this.tx + this.tw - 22, y: this.ty - 40, r: 21 };

      this.rackBalls();
      this.hud({
        p0sub: this.variant === '8ball' ? 'Open table' : 'Hit lowest ball',
        p1sub: this.variant === '8ball' ? 'Open table' : 'Hit lowest ball',
        score0: 0,
        score1: 0,
        status: `${this.playerName(this.turn)}: Drag to aim, pull cue to shoot`
      });
      if (this.cpuTurn) {
        this.wait(800, () => this.cpuTakeShot());
      }
    }

    resetCueBall(x, y) {
      this.cueBall.x = x != null ? x : (this.tx + this.tw / 2);
      this.cueBall.y = y != null ? y : (this.ty + this.th * 0.72);
      this.cueBall.vx = 0;
      this.cueBall.vy = 0;
      this.cueBall.scale = 1.0;
      this.cueBall.alpha = 1.0;
      this.cueBall.sunk = false;
      this.cueBall.sinking = null;
    }

    cpuShoot() {
      return this.cpuTakeShot();
    }

    skipCpu() {
      if (!this.cpuTurn || this.over) return;
      if (!this.moving) {
        this.cpuTakeShot();
      }
      let guard = 0;
      while (this.moving && guard < 600) {
        this.update(0.05);
        guard++;
      }
    }

    rackBalls() {
      this.balls = [];
      const cx = this.tx + this.tw / 2;
      const cy = this.ty + this.th * 0.72; // Cue ball near bottom

      // Cue ball (id: 0)
      this.cueBall = { id: 0, x: cx, y: cy, vx: 0, vy: 0, r: this.r, sunk: false, type: 'cue' };
      this.balls.push(this.cueBall);

      const rackY = this.ty + this.th * 0.28;
      const r = this.r;
      const d = r * 2.02;

      if (this.variant === '8ball') {
        // Standard 15-ball triangle rack: 8-ball in center, corners one solid one stripe
        const order = [
          1,
          9, 2,
          3, 8, 10,
          11, 4, 12, 5,
          13, 14, 6, 7, 15
        ];
        let idx = 0;
        for (let row = 0; row < 5; row++) {
          const rowY = rackY - row * (d * 0.866);
          const startX = cx - (row * d) / 2;
          for (let col = 0; col <= row; col++) {
            const id = order[idx++];
            const type = id === 8 ? 'eight' : id <= 7 ? 'solid' : 'stripe';
            this.balls.push({
              id,
              x: startX + col * d,
              y: rowY,
              vx: 0,
              vy: 0,
              r: this.r,
              sunk: false,
              type
            });
          }
        }
      } else {
        // 9-ball diamond rack: 1 ball at the apex, 9 ball in the center
        const diamond = [
          [1],
          [2, 3],
          [4, 9, 5],
          [6, 7],
          [8]
        ];
        for (let row = 0; row < diamond.length; row++) {
          const count = diamond[row].length;
          const rowY = rackY - (row - 2) * (d * 0.866);
          const startX = cx - ((count - 1) * d) / 2;
          for (let col = 0; col < count; col++) {
            const id = diamond[row][col];
            this.balls.push({
              id,
              x: startX + col * d,
              y: rowY,
              vx: 0,
              vy: 0,
              r: this.r,
              sunk: false,
              type: id === 9 ? 'nine' : 'ball'
            });
          }
        }
      }
    }

    lowestBallOnTable() {
      let min = 99;
      for (const b of this.balls) {
        if (!b.sunk && b.id > 0 && b.id < min) min = b.id;
      }
      return min;
    }

    /* ---------- Input handlers ---------- */
    updateSpin(dx, dy, maxDist) {
      let nx = dx / maxDist;
      let ny = -dy / maxDist; // up is positive topspin
      const len = Math.hypot(nx, ny);
      if (len > 1) {
        nx /= len;
        ny /= len;
      }
      this.cueSpin.x = Math.round(nx * 100) / 100;
      this.cueSpin.y = Math.round(ny * 100) / 100;
    }

    onDown(p) {
      if (this.over || this.cpuTurn) return;

      // 1. If Spin Modal is open, handle its buttons and strike point drag
      if (this.spinModalOpen) {
        const cx = this.W / 2;
        const cy = 350;
        const modalR = 75;

        // Reset button: [cx - 110, cy + 95, 100, 36]
        if (p.x >= cx - 110 && p.x <= cx - 10 && p.y >= cy + 95 && p.y <= cy + 131) {
          this.cueSpin.x = 0;
          this.cueSpin.y = 0;
          Sound.tap();
          return;
        }

        // Done button: [cx + 10, cy + 95, 100, 36]
        if (p.x >= cx + 10 && p.x <= cx + 110 && p.y >= cy + 95 && p.y <= cy + 131) {
          this.spinModalOpen = false;
          Sound.click();
          return;
        }

        // Inside large cue ball
        const d = Math.hypot(p.x - cx, p.y - cy);
        if (d <= modalR + 12) {
          this.draggingSpin = true;
          this.updateSpin(p.x - cx, p.y - cy, modalR * 0.75);
          Sound.tap();
          return;
        }

        // Tapping outside card closes modal
        this.spinModalOpen = false;
        Sound.click();
        return;
      }

      if (this.moving) return;

      // 2. Check tap on Mini Spin Widget (top right)
      const sw = this.spinWidget;
      if (Math.hypot(p.x - sw.x, p.y - sw.y) <= sw.r + 8) {
        this.spinModalOpen = true;
        Sound.tap();
        return;
      }

      // 3. Ball-in-hand placement or drag
      if (this.ballInHand) {
        // If clicking near cue ball, start dragging it
        if (Math.hypot(p.x - this.cueBall.x, p.y - this.cueBall.y) < this.r * 3.0) {
          this.draggingCueBall = true;
          return;
        }
        // Direct tap on table to place cue ball
        if (p.x >= this.minX && p.x <= this.maxX && p.y >= this.minY && p.y <= this.maxY) {
          const overlap = this.balls.some(b => !b.sunk && b.id !== 0 && U.dist(p.x, p.y, b.x, b.y) < this.r * 2.2);
          if (!overlap) {
            this.resetCueBall(p.x, p.y);
            this.draggingCueBall = true;
            Sound.tap();
          }
        }
        return;
      }

      // 4. Left power slider hit (x: 5 to 58, y within table bounds)
      if (p.x < 58 && p.y >= this.ty + 20 && p.y <= this.ty + this.th) {
        this.draggingPower = true;
        this.updatePower(p.y);
        return;
      }

      // 5. Touching anywhere else on the table freely aims the stick
      this.draggingAim = true;
      this.updateAim(p);
    }

    onMove(p) {
      if (this.spinModalOpen) {
        if (this.draggingSpin) {
          const cx = this.W / 2;
          const cy = 350;
          const modalR = 75;
          this.updateSpin(p.x - cx, p.y - cy, modalR * 0.75);
        }
        return;
      }

      if (this.moving || this.over || this.cpuTurn) return;

      if (this.ballInHand && this.draggingCueBall) {
        const clampedX = U.clamp(p.x, this.minX, this.maxX);
        const clampedY = U.clamp(p.y, this.minY, this.maxY);
        const overlap = this.balls.some(b => !b.sunk && b.id !== 0 && U.dist(clampedX, clampedY, b.x, b.y) < this.r * 2.2);
        if (!overlap) {
          this.cueBall.x = clampedX;
          this.cueBall.y = clampedY;
        }
        return;
      }

      if (this.draggingPower) {
        this.updatePower(p.y);
      } else if (this.draggingAim) {
        this.updateAim(p);
      }
    }

    onUp() {
      if (this.spinModalOpen) {
        this.draggingSpin = false;
        return;
      }

      if (this.ballInHand && this.draggingCueBall) {
        this.draggingCueBall = false;
        this.ballInHand = false;
        this.status(`${this.playerName(this.turn)}: Ball placed. Aim and shoot!`);
        Sound.tap();
        return;
      }

      if (this.draggingPower && this.power > 0.05) {
        this.shoot(this.power);
      }
      this.draggingPower = false;
      this.draggingAim = false;
      this.power = 0;
    }

    updatePower(y) {
      const top = this.ty + 60, btm = this.ty + this.th - 60;
      const norm = U.clamp((y - top) / (btm - top), 0, 1);
      this.power = norm;
    }

    updateAim(p) {
      const dx = p.x - this.cueBall.x;
      const dy = p.y - this.cueBall.y;
      if (Math.hypot(dx, dy) > 8) {
        this.aimAngle = Math.atan2(dy, dx);
      }
    }

    shoot(power) {
      if (this.moving || this.cueBall.sunk) return;
      this.moving = true;
      this.aiming = false;
      this.firstContact = null;
      this.pocketedThisShot = [];
      this.scratch = false;
      this.activeSpin = { x: this.cueSpin.x, y: this.cueSpin.y };

      // Snapshot pre-shot state for accurate foul rules and group detection
      this._lowestBeforeShot = this.lowestBallOnTable();
      this._groupsBeforeShot = [this.groups[0], this.groups[1]];
      const curGroup = this.groups[this.turn];
      this._ownRemainingBeforeShot = curGroup
        ? this.balls.filter(b => !b.sunk && b.type === curGroup).length
        : 0;

      // Realistic speed curve fitting chosen pull bar effort
      const speed = U.lerp(180, 1350, Math.pow(power, 1.15));
      this.cueBall.vx = Math.cos(this.aimAngle) * speed;
      this.cueBall.vy = Math.sin(this.aimAngle) * speed;
      Sound.cue(power);
    }

    /* ---------- Physics Loop ---------- */
    update(dt) {
      // CPU Watchdog: ensures CPU never freezes
      if (this.cpuTurn && !this.moving && !this.over) {
        this.cpuIdleTimer = (this.cpuIdleTimer || 0) + dt;
        if (this.cpuIdleTimer > 1.8) {
          this.cpuIdleTimer = 0;
          this.cpuTakeShot();
        }
      } else {
        this.cpuIdleTimer = 0;
      }

      if (!this.moving) return;

      const subSteps = 8;
      const sdt = dt / subSteps;

      const ym = this.ty + this.th / 2;
      const cornerGap = 36;
      const sideGap = 24;

      // 12 cushion mouth knuckle points
      const knuckles = [
        { x: this.tx + cornerGap, y: this.minY },
        { x: this.tx + this.tw - cornerGap, y: this.minY },
        { x: this.tx + cornerGap, y: this.maxY },
        { x: this.tx + this.tw - cornerGap, y: this.maxY },
        { x: this.minX, y: this.ty + cornerGap },
        { x: this.minX, y: ym - sideGap },
        { x: this.minX, y: ym + sideGap },
        { x: this.minX, y: this.ty + this.th - cornerGap },
        { x: this.maxX, y: this.ty + cornerGap },
        { x: this.maxX, y: ym - sideGap },
        { x: this.maxX, y: ym + sideGap },
        { x: this.maxX, y: this.ty + this.th - cornerGap }
      ];

      for (let s = 0; s < subSteps; s++) {
        // Integrate position & cushion bounce
        for (const b of this.balls) {
          if (b.sunk) continue;

          b.x += b.vx * sdt;
          b.y += b.vy * sdt;

          // Friction
          const friction = Math.pow(0.985, sdt * 60);
          b.vx *= friction;
          b.vy *= friction;
          if (Math.hypot(b.vx, b.vy) < 2) {
            b.vx = 0;
            b.vy = 0;
          }

          // 3D ball roll rotation tracking
          const bspd = Math.hypot(b.vx, b.vy);
          if (bspd > 0.5) {
            b.rollAngle = (b.rollAngle || 0) + (bspd * sdt) / (b.r || this.r);
            b.rollDir = Math.atan2(b.vy, b.vx);
          }

          // Check pocket drops & funnel suction
          for (const p of this.pockets) {
            const dist = U.dist(b.x, b.y, p.x, p.y);
            if (dist < p.r * 1.15) {
              const pull = (1 - dist / (p.r * 1.15)) * 180 * sdt;
              b.vx += ((p.x - b.x) / (dist || 1)) * pull;
              b.vy += ((p.y - b.y) / (dist || 1)) * pull;
            }
            if (dist < p.r * 1.05) {
              if (!b.sinking && !b.sunk) {
                this.pocketBall(b, p);
              }
              break;
            }
          }
          if (b.sunk || b.sinking) continue;

          // Cushion bounds with open gaps at all 6 pocket mouths
          const inTopCushionX = b.x >= this.tx + cornerGap && b.x <= this.tx + this.tw - cornerGap;
          const inBtmCushionX = b.x >= this.tx + cornerGap && b.x <= this.tx + this.tw - cornerGap;
          const inSideCushionY = (b.y >= this.ty + cornerGap && b.y <= ym - sideGap) || (b.y >= ym + sideGap && b.y <= this.ty + this.th - cornerGap);

          let hitRail = false;
          if (inSideCushionY) {
            if (b.x < this.minX && b.vx < 0) {
              b.x = this.minX;
              b.vx = -b.vx * 0.82;
              hitRail = true;
              if (b.id === 0 && this.activeSpin && this.activeSpin.x !== 0) {
                b.vy -= this.activeSpin.x * Math.abs(b.vx) * 0.45;
                this.activeSpin.x *= 0.55;
              }
            }
            if (b.x > this.maxX && b.vx > 0) {
              b.x = this.maxX;
              b.vx = -b.vx * 0.82;
              hitRail = true;
              if (b.id === 0 && this.activeSpin && this.activeSpin.x !== 0) {
                b.vy += this.activeSpin.x * Math.abs(b.vx) * 0.45;
                this.activeSpin.x *= 0.55;
              }
            }
          }
          if (inTopCushionX && b.y < this.minY && b.vy < 0) {
            b.y = this.minY;
            b.vy = -b.vy * 0.82;
            hitRail = true;
            if (b.id === 0 && this.activeSpin && this.activeSpin.x !== 0) {
              b.vx += this.activeSpin.x * Math.abs(b.vy) * 0.45;
              this.activeSpin.x *= 0.55;
            }
          }
          if (inBtmCushionX && b.y > this.maxY && b.vy > 0) {
            b.y = this.maxY;
            b.vy = -b.vy * 0.82;
            hitRail = true;
            if (b.id === 0 && this.activeSpin && this.activeSpin.x !== 0) {
              b.vx += this.activeSpin.x * Math.abs(b.vy) * 0.45;
              this.activeSpin.x *= 0.55;
            }
          }

          // Knuckle mouth corner bumper reflections
          for (const k of knuckles) {
            const kdx = b.x - k.x;
            const kdy = b.y - k.y;
            const kdist = Math.hypot(kdx, kdy);
            const kmin = b.r || this.r;
            if (kdist > 0 && kdist < kmin) {
              const knx = kdx / kdist;
              const kny = kdy / kdist;
              b.x = k.x + knx * kmin;
              b.y = k.y + kny * kmin;
              const kdot = b.vx * knx + b.vy * kny;
              if (kdot < 0) {
                b.vx -= 1.82 * kdot * knx;
                b.vy -= 1.82 * kdot * kny;
                hitRail = true;
              }
            }
          }

          // Absolute hard safety table bounds: under NO circumstances does a ball escape table
          const minSafeX = this.tx + 7;
          const maxSafeX = this.tx + this.tw - 7;
          const minSafeY = this.ty + 7;
          const maxSafeY = this.ty + this.th - 7;
          if (b.x < minSafeX) { b.x = minSafeX; b.vx = Math.abs(b.vx) * 0.6; hitRail = true; }
          if (b.x > maxSafeX) { b.x = maxSafeX; b.vx = -Math.abs(b.vx) * 0.6; hitRail = true; }
          if (b.y < minSafeY) { b.y = minSafeY; b.vy = Math.abs(b.vy) * 0.6; hitRail = true; }
          if (b.y > maxSafeY) { b.y = maxSafeY; b.vy = -Math.abs(b.vy) * 0.6; hitRail = true; }

          if (hitRail && Math.hypot(b.vx, b.vy) > 30) {
            Sound.thud(Math.min(1, Math.hypot(b.vx, b.vy) / 600));
          }
        }

        // Ball-to-ball elastic collisions
        const active = this.balls.filter(b => !b.sunk && !b.sinking);
        for (let i = 0; i < active.length; i++) {
          for (let j = i + 1; j < active.length; j++) {
            const b1 = active[i];
            const b2 = active[j];
            let dx = b2.x - b1.x;
            let dy = b2.y - b1.y;
            let dist = Math.hypot(dx, dy);
            const minDist = (b1.r || this.r) + (b2.r || this.r);

            if (dist < minDist) {
              if (dist <= 0.0001) {
                dx = 0.1; dy = 0.1; dist = 0.1414;
              }
              const nx = dx / dist;
              const ny = dy / dist;
              const overlap = minDist - dist;

              b1.x -= nx * overlap * 0.5;
              b1.y -= ny * overlap * 0.5;
              b2.x += nx * overlap * 0.5;
              b2.y += ny * overlap * 0.5;

              // Elastic collision impulse along normal
              const kx = b1.vx - b2.vx;
              const ky = b1.vy - b2.vy;
              const p = 2 * (nx * kx + ny * ky) / 2; // equal masses

              b1.vx -= p * nx * 0.96;
              b1.vy -= p * ny * 0.96;
              b2.vx += p * nx * 0.96;
              b2.vy += p * ny * 0.96;

              const isCueHit = (b1.id === 0 || b2.id === 0);
              if (isCueHit && !this.firstContact) {
                this.firstContact = b1.id === 0 ? b2 : b1;
              }

              // Apply cue ball English / Topspin / Backspin on contact
              if (isCueHit && this.activeSpin) {
                const cue = b1.id === 0 ? b1 : b2;
                const spd = Math.hypot(cue.vx, cue.vy);
                const aimDirX = Math.cos(this.aimAngle);
                const aimDirY = Math.sin(this.aimAngle);

                // Topspin (follow through)
                if (this.activeSpin.y > 0.05) {
                  const follow = this.activeSpin.y * Math.max(spd, 160) * 0.44;
                  cue.vx += aimDirX * follow;
                  cue.vy += aimDirY * follow;
                }
                // Backspin (draw / screw-back)
                else if (this.activeSpin.y < -0.05) {
                  const draw = Math.abs(this.activeSpin.y) * Math.max(spd, 200) * 0.58;
                  cue.vx -= aimDirX * draw;
                  cue.vy -= aimDirY * draw;
                }

                // Side spin (English) deflection impulse
                if (Math.abs(this.activeSpin.x) > 0.05) {
                  const perpX = -aimDirY;
                  const perpY = aimDirX;
                  const english = this.activeSpin.x * Math.max(spd, 150) * 0.22;
                  cue.vx += perpX * english;
                  cue.vy += perpY * english;
                }

                // Dissipate spin after contact
                this.activeSpin.y *= 0.18;
                this.activeSpin.x *= 0.55;
              }

              const relSpeed = Math.hypot(kx, ky);
              if (relSpeed > 25) Sound.clack(Math.min(1, relSpeed / 500));
            }
          }
        }
      }

      // Sinking ball animations into pockets with 3D swirl
      for (const b of this.balls) {
        if (b.sinking) {
          b.sinking.t += dt;
          const k = Math.min(1, b.sinking.t / b.sinking.dur);
          const p = b.sinking;
          const ang = (p.startAngle || 0) + k * Math.PI * 3.5;
          const swirlRad = (1 - k) * 7;
          b.x = U.lerp(p.startX, p.px, k) + Math.cos(ang) * swirlRad;
          b.y = U.lerp(p.startY, p.py, k) + Math.sin(ang) * swirlRad;
          b.scale = 1 - k * 0.70;
          b.alpha = 1 - k * 0.85;
          if (k >= 1) {
            b.sunk = true;
            b.sinking = null;
            b.vx = 0;
            b.vy = 0;
          }
        }
      }

      // Check if all balls have come to rest
      const stillMoving = this.balls.some(b => b.sinking || (!b.sunk && Math.hypot(b.vx, b.vy) > 1));
      if (!stillMoving) {
        this.moving = false;
        this.resolveTurn();
      }
    }

    pocketBall(b, p) {
      if (b.sinking || b.sunk) return;
      b.sinking = {
        px: p.x,
        py: p.y,
        startX: b.x,
        startY: b.y,
        startAngle: Math.atan2(b.y - p.y, b.x - p.x),
        t: 0,
        dur: 0.40
      };
      b.vx = 0;
      b.vy = 0;
      Sound.pocket();
      this.fx.burst(p.x, p.y, 14, { color: '#ffd166', speed: 90, life: 0.5 });

      if (b.id === 0) {
        this.scratch = true;
      } else {
        this.pocketedThisShot.push(b);
      }
    }

    /* ---------- Game Rules & Turn Resolution ---------- */
    resolveTurn() {
      if (this.cueBall.sunk) {
        this.scratch = true;
      }

      const p = this.turn;
      const opp = 1 - p;

      // 8-Ball Rules
      if (this.variant === '8ball') {
        const eightSunk = this.pocketedThisShot.some(b => b.id === 8);
        const isBreak = this.isBreakShot;
        this.isBreakShot = false;

        if (eightSunk) {
          if (isBreak) {
            // Re-spot 8-ball on foot spot per official rules
            const eb = this.balls.find(b => b.id === 8);
            eb.sunk = false;
            eb.sinking = null;
            eb.scale = 1.0;
            eb.alpha = 1.0;
            eb.x = this.tx + this.tw / 2;
            eb.y = this.ty + this.th * 0.28;
            this.banner('8-BALL SPOTTED!', { color: '#ffd166' });
          } else {
            const hadOwnRemaining = this._ownRemainingBeforeShot > 0;
            if (hadOwnRemaining || this.scratch || !this._groupsBeforeShot[p]) {
              this.finish({
                winner: opp,
                title: `${this.playerName(opp)} wins!`,
                text: `${this.playerName(p)} pocketed the 8-ball prematurely or scratched.`
              });
            } else {
              this.finish({
                winner: p,
                title: `${this.playerName(p)} wins!`,
                text: `Clean 8-ball finish!`
              });
            }
            return;
          }
        }

        // Scratch handling: table remains open if not claimed yet, turn passes to opponent
        if (this.scratch) {
          this.ballInHand = true;
          this.resetCueBall(this.tx + this.tw / 2, this.ty + this.th * 0.72);
          this.turn = opp;
          this.banner('SCRATCH!', { color: '#ff5d6c' });
          this.status(`${this.playerName(opp)}: Ball in hand! Tap table to place cue ball.`);
          this.updateHUD();
          this.prepNext();
          return;
        }

        // Group assignment (open table rules):
        // On break, table remains open even if balls are pocketed.
        // After break, first legal numbered ball pocketed determines groups.
        let legalSink = false;
        if (!this._groupsBeforeShot[0]) {
          if (!isBreak) {
            const firstNumbered = this.pocketedThisShot.find(b => b.id !== 8);
            if (firstNumbered) {
              this.groups[p] = firstNumbered.type;
              this.groups[opp] = firstNumbered.type === 'solid' ? 'stripe' : 'solid';
              legalSink = true;
              this.banner(firstNumbered.type.toUpperCase() + 'S!', { color: '#ffd166' });
            }
          } else {
            // Making balls on break allows shooter to continue on open table
            legalSink = this.pocketedThisShot.some(b => b.id !== 8);
          }
        } else {
          legalSink = this.pocketedThisShot.some(b => b.type === this._groupsBeforeShot[p]);
        }

        // Legal first contact check:
        // Must hit at least one ball.
        // On open table: cannot hit 8-ball first.
        // On closed table: must hit own group first, or if group cleared, must hit 8-ball first.
        let foul = false;
        if (!this.firstContact) {
          foul = true;
        } else if (!this._groupsBeforeShot[p]) {
          if (this.firstContact.id === 8) foul = true;
        } else {
          const hadOwnRemaining = this._ownRemainingBeforeShot > 0;
          if (hadOwnRemaining && this.firstContact.type !== this._groupsBeforeShot[p]) foul = true;
          if (!hadOwnRemaining && this.firstContact.id !== 8) foul = true;
        }

        if (foul) {
          // If a foul occurred, any group claim attempted on this shot is void
          if (!this._groupsBeforeShot[0]) {
            this.groups[0] = null;
            this.groups[1] = null;
          }
          this.banner('FOUL!', { color: '#ff5d6c' });
          this.ballInHand = true;
          this.resetCueBall(this.tx + this.tw / 2, this.ty + this.th * 0.72);
          this.turn = opp;
          this.status(`${this.playerName(opp)}: Ball in hand after foul.`);
        } else if (legalSink) {
          this.status(`${this.playerName(p)} pockets a ball and continues!`);
        } else {
          this.turn = opp;
          this.status(`${this.playerName(opp)}'s turn.`);
        }
      }
      // 9-Ball Rules
      else {
        // Crucial fix: compare first contact against the lowest ball BEFORE the shot was taken!
        const lowestTarget = this._lowestBeforeShot || this.lowestBallOnTable();
        const nineSunk = this.pocketedThisShot.some(b => b.id === 9);

        if (this.scratch) {
          if (nineSunk) {
            // Re-spot 9-ball on foot spot
            const nb = this.balls.find(b => b.id === 9);
            nb.sunk = false;
            nb.sinking = null;
            nb.scale = 1.0;
            nb.alpha = 1.0;
            nb.x = this.tx + this.tw / 2;
            nb.y = this.ty + this.th * 0.28;
          }
          this.ballInHand = true;
          this.resetCueBall(this.tx + this.tw / 2, this.ty + this.th * 0.72);
          this.turn = opp;
          this.banner('SCRATCH!', { color: '#ff5d6c' });
          this.status(`${this.playerName(opp)}: Ball in hand!`);
          this.updateHUD();
          this.prepNext();
          return;
        }

        const hitLowestFirst = this.firstContact && this.firstContact.id === lowestTarget;
        if (!hitLowestFirst) {
          if (nineSunk) {
            const nb = this.balls.find(b => b.id === 9);
            nb.sunk = false;
            nb.sinking = null;
            nb.scale = 1.0;
            nb.alpha = 1.0;
            nb.x = this.tx + this.tw / 2;
            nb.y = this.ty + this.th * 0.28;
          }
          this.banner('FOUL!', { color: '#ff5d6c' });
          this.ballInHand = true;
          this.resetCueBall(this.tx + this.tw / 2, this.ty + this.th * 0.72);
          this.turn = opp;
          this.status(`${this.playerName(opp)}: Ball in hand (must hit lowest ball #${lowestTarget}).`);
        } else if (nineSunk) {
          this.score[p] += this.pocketedThisShot.length;
          this.updateHUD();
          this.finish({
            winner: p,
            title: `${this.playerName(p)} wins!`,
            text: `9-ball pocketed legally!`
          });
          return;
        } else if (this.pocketedThisShot.length > 0) {
          this.score[p] += this.pocketedThisShot.length;
          this.status(`${this.playerName(p)} pockets ball and continues!`);
        } else {
          this.turn = opp;
          this.status(`${this.playerName(opp)}'s turn.`);
        }
      }

      this.updateHUD();
      this.prepNext();
    }

    updateHUD() {
      const solidsLeft = this.balls.filter(b => !b.sunk && b.type === 'solid').length;
      const stripesLeft = this.balls.filter(b => !b.sunk && b.type === 'stripe').length;

      const subFor = i => {
        if (this.variant === '8ball') {
          if (!this.groups[i]) return 'Open table';
          const cnt = this.groups[i] === 'solid' ? solidsLeft : stripesLeft;
          return `${this.groups[i]}s · ${cnt} left`;
        }
        return `Target: #${this.lowestBallOnTable()}`;
      };

      const scoreFor = i => {
        if (this.variant === '8ball') {
          if (!this.groups[i]) return 0;
          return this.groups[i] === 'solid' ? 7 - solidsLeft : 7 - stripesLeft;
        }
        return this.score[i] || 0;
      };

      this.hud({
        score0: scoreFor(0),
        score1: scoreFor(1),
        p0sub: subFor(0),
        p1sub: subFor(1),
        turn: this.turn
      });
    }

    prepNext() {
      this.aiming = true;
      this.cueSpin = { x: 0, y: 0 };
      this.activeSpin = { x: 0, y: 0 };
      this.spinModalOpen = false;
      this.draggingSpin = false;
      if (this.mode === 'local' && this.humanTurn) {
        // Hand off if needed
      }
      if (this.cpuTurn && !this.over) {
        this.wait(600, () => this.cpuTakeShot());
      }
    }

    /* ---------- CPU AI ---------- */
    cpuTakeShot() {
      if (this.over || !this.cpuTurn) return;

      if (this.ballInHand) {
        // Place cue ball with a clear line to target balls
        this.resetCueBall(this.tx + this.tw / 2 + U.rand(-35, 35), this.ty + this.th * 0.68);
        this.ballInHand = false;
      }

      const playerGroup = this.groups[1];
      let candidateBalls = this.balls.filter(b => !b.sunk && !b.sinking && b.id !== 0);

      if (this.variant === '8ball') {
        if (playerGroup) {
          const own = candidateBalls.filter(b => b.type === playerGroup);
          candidateBalls = own.length > 0 ? own : candidateBalls.filter(b => b.id === 8);
        } else {
          // Open table: avoid 8-ball
          candidateBalls = candidateBalls.filter(b => b.id !== 8);
        }
      } else {
        const lowest = this.lowestBallOnTable();
        candidateBalls = candidateBalls.filter(b => b.id === lowest);
      }

      if (!candidateBalls.length) candidateBalls = this.balls.filter(b => !b.sunk && !b.sinking && b.id !== 0);

      // Check whether a line of sight between two points is clear of other balls
      const isClear = (x1, y1, x2, y2, ignoreIds = []) => {
        for (const b of this.balls) {
          if (b.sunk || b.sinking || ignoreIds.includes(b.id)) continue;
          const d = U.distToSeg(b.x, b.y, x1, y1, x2, y2);
          if (d < this.r * 1.95) return false;
        }
        return true;
      };

      // Find best target ball + pocket combination with clean trajectories
      let bestShot = null;
      let bestScore = -9999;

      for (const target of candidateBalls) {
        for (const pocket of this.pockets) {
          const tpX = pocket.x - target.x;
          const tpY = pocket.y - target.y;
          const tpDist = Math.hypot(tpX, tpY);
          const tpNormX = tpX / tpDist;
          const tpNormY = tpY / tpDist;

          // Ghost ball center position
          const gx = target.x - tpNormX * ((target.r || this.r) * 2);
          const gy = target.y - tpNormY * ((target.r || this.r) * 2);

          // Vector from cue ball to ghost ball
          const cgX = gx - this.cueBall.x;
          const cgY = gy - this.cueBall.y;
          const cgDist = Math.hypot(cgX, cgY);

          // Dot product between cue->ghost and target->pocket (closer to 1 is a direct straight-in shot)
          const cut = (cgX * tpNormX + cgY * tpNormY) / cgDist;
          if (cut < 0.10) continue; // too sharp a cut angle

          // Raycast obstacle occlusion check
          const cueClear = isClear(this.cueBall.x, this.cueBall.y, gx, gy, [0, target.id]);
          const targetClear = isClear(target.x, target.y, pocket.x, pocket.y, [target.id]);

          let score = cut * 250 - tpDist * 0.22 - cgDist * 0.14;
          if (cueClear && targetClear) score += 300; // huge bonus for clean unobstructed shot
          else if (!cueClear || !targetClear) score -= 400; // heavily penalize blocked shots

          if (score > bestScore) {
            bestScore = score;
            bestShot = { gx, gy, dist: cgDist + tpDist, target, cut };
          }
        }
      }

      // Difficulty calibration:
      // Easy: 45% accuracy, higher noise
      // Medium: 80% accuracy, clean cut angles
      // Hard: 96% accuracy, calculates ghost ball collision angle & distance-calibrated power
      const skill = this.cpuSkill(0.45, 0.80, 0.96);
      let aimAngle;
      if (bestShot && Math.random() < skill) {
        aimAngle = Math.atan2(bestShot.gy - this.cueBall.y, bestShot.gx - this.cueBall.x);
        aimAngle += U.gauss() * (1 - skill) * 0.05;
      } else {
        const fallback = U.pick(candidateBalls) || { x: this.tx + this.tw / 2, y: this.ty + this.th * 0.28 };
        aimAngle = Math.atan2(fallback.y - this.cueBall.y, fallback.x - this.cueBall.x);
        if (Math.random() > skill) aimAngle += U.gauss() * 0.12;
      }

      this.aimAngle = aimAngle;
      this.status(`CPU is lining up a shot...`);

      this.wait(600, () => {
        const totalDist = bestShot ? (bestShot.dist + 80) : 340;
        const basePwr = U.clamp(totalDist / 520, 0.42, 0.88);
        const pwr = this.cpuSkill(basePwr * 0.85, basePwr, basePwr * 1.05);
        this.shoot(pwr);
      });
    }

    /* ---------- Raycast Ghost Ball Aiming Line ---------- */
    calcAimRay() {
      const dirX = Math.cos(this.aimAngle);
      const dirY = Math.sin(this.aimAngle);
      let closestDist = 9999;
      let hitBall = null;

      // Distance to rail boundary
      let railDist = 600;
      if (dirX > 0) railDist = Math.min(railDist, (this.maxX - this.cueBall.x) / dirX);
      if (dirX < 0) railDist = Math.min(railDist, (this.minX - this.cueBall.x) / dirX);
      if (dirY > 0) railDist = Math.min(railDist, (this.maxY - this.cueBall.y) / dirY);
      if (dirY < 0) railDist = Math.min(railDist, (this.minY - this.cueBall.y) / dirY);
      railDist = Math.max(0, railDist);

      for (const b of this.balls) {
        if (b.sunk || b.id === 0) continue;
        const toX = b.x - this.cueBall.x;
        const toY = b.y - this.cueBall.y;
        const proj = toX * dirX + toY * dirY;
        if (proj <= 0) continue;

        const perpDist2 = toX * toX + toY * toY - proj * proj;
        const r2 = (this.r * 2) * (this.r * 2);
        if (perpDist2 < r2) {
          const hitDist = proj - Math.sqrt(r2 - perpDist2);
          if (hitDist > 0 && hitDist < closestDist && hitDist < railDist) {
            closestDist = hitDist;
            hitBall = b;
          }
        }
      }

      if (hitBall) {
        const gx = this.cueBall.x + dirX * closestDist;
        const gy = this.cueBall.y + dirY * closestDist;
        // Collision normal from ghost ball to target ball
        const nx = hitBall.x - gx;
        const ny = hitBall.y - gy;
        const nd = Math.hypot(nx, ny) || 1;
        const targetDirX = nx / nd;
        const targetDirY = ny / nd;

        // Tangent direction for deflected cue ball
        const cueDirX = -targetDirY * Math.sign(dirX * -targetDirY + dirY * targetDirX);
        const cueDirY = targetDirX * Math.sign(dirX * -targetDirY + dirY * targetDirX);

        return {
          hit: true,
          gx,
          gy,
          targetBall: hitBall,
          targetDirX,
          targetDirY,
          cueDirX,
          cueDirY
        };
      }

      return {
        hit: false,
        gx: this.cueBall.x + dirX * railDist,
        gy: this.cueBall.y + dirY * railDist
      };
    }

    /* ---------- Rendering ---------- */
    renderBackdrop(c, w, h) {
      // Warm dark wood floor background
      const g = c.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, Math.max(w, h));
      g.addColorStop(0, '#1a1436');
      g.addColorStop(1, '#0b0920');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }

    render(c) {
      // 1. Table Outer Wood Rail
      const x = this.tx, y = this.ty, w = this.tw, h = this.th;
      c.save();
      c.shadowColor = 'rgba(0,0,0,0.6)';
      c.shadowBlur = 28;
      c.shadowOffsetY = 12;

      // Beveled wood frame
      const wood = c.createLinearGradient(x, y, x + w, y + h);
      wood.addColorStop(0, '#5a2e17');
      wood.addColorStop(0.5, '#783e1f');
      wood.addColorStop(1, '#4a2412');
      c.fillStyle = wood;
      U.rr(c, x - 18, y - 18, w + 36, h + 36, 26);
      c.fill();
      c.restore();

      // Rail sight diamonds
      c.fillStyle = '#ffdfa0';
      const drawDiamonds = () => {
        // Vertical sights
        for (let i = 1; i <= 3; i++) {
          const dy = y + (h / 4) * i;
          U.circle(c, x - 9, dy, 2.5); c.fill();
          U.circle(c, x + w + 9, dy, 2.5); c.fill();
        }
        // Horizontal sights
        for (let i = 1; i <= 2; i++) {
          const dx = x + (w / 3) * i;
          U.circle(c, dx, y - 9, 2.5); c.fill();
          U.circle(c, dx, y + h + 9, 2.5); c.fill();
        }
      };
      drawDiamonds();

      // 2. Slate Bed Cloth (Green Baize)
      const cloth = c.createRadialGradient(x + w / 2, y + h / 2, 60, x + w / 2, y + h / 2, h * 0.7);
      cloth.addColorStop(0, '#1e824c');
      cloth.addColorStop(1, '#145a32');
      c.fillStyle = cloth;
      U.rr(c, x, y, w, h, 14);
      c.fill();

      // Inner cushion stroke
      c.strokeStyle = '#0e4424';
      c.lineWidth = 8;
      U.rr(c, x + 4, y + 4, w - 8, h - 8, 10);
      c.stroke();

      // Head string line & spot (subtle)
      c.strokeStyle = 'rgba(255,255,255,0.12)';
      c.lineWidth = 1.5;
      c.setLineDash([4, 4]);
      c.beginPath();
      c.moveTo(this.minX, this.ty + this.th * 0.72);
      c.lineTo(this.maxX, this.ty + this.th * 0.72);
      c.stroke();
      c.setLineDash([]);

      // Foot spot
      c.fillStyle = 'rgba(0,0,0,0.35)';
      U.circle(c, x + w / 2, this.ty + this.th * 0.28, 3);
      c.fill();

      // 3. Pockets with 3D drop depth and leather rim
      for (const p of this.pockets) {
        c.save();
        // Outer drop shadow on table cloth
        c.fillStyle = 'rgba(0,0,0,0.55)';
        U.circle(c, p.x, p.y + 1.5, p.r + 3);
        c.fill();

        // Dark leather rim / pocket mouth
        c.fillStyle = '#18120c';
        U.circle(c, p.x, p.y, p.r + 1.5);
        c.fill();
        c.strokeStyle = '#382b20';
        c.lineWidth = 2;
        c.stroke();

        // 3D inner cup depth gradient
        const innerGrad = c.createRadialGradient(p.x, p.y, 2, p.x, p.y, p.r);
        innerGrad.addColorStop(0, '#020305');
        innerGrad.addColorStop(0.75, '#080a10');
        innerGrad.addColorStop(1, '#181a26');
        c.fillStyle = innerGrad;
        U.circle(c, p.x, p.y, p.r);
        c.fill();
        c.restore();
      }

      // 4. Aiming Guidelines (when aiming & not moving)
      if (this.aiming && !this.moving && !this.cueBall.sunk && !this.ballInHand) {
        const ray = this.calcAimRay();

        // Line from cue ball to ghost ball
        c.strokeStyle = 'rgba(255, 255, 255, 0.75)';
        c.lineWidth = 2;
        c.setLineDash([5, 5]);
        c.beginPath();
        c.moveTo(this.cueBall.x, this.cueBall.y);
        c.lineTo(ray.gx, ray.gy);
        c.stroke();
        c.setLineDash([]);

        // Ghost ball at impact point
        c.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        c.lineWidth = 1.8;
        U.circle(c, ray.gx, ray.gy, this.r);
        c.stroke();

        if (ray.hit) {
          // Trajectory of object ball into pocket
          c.strokeStyle = '#ffd166';
          c.lineWidth = 2.2;
          c.beginPath();
          c.moveTo(ray.targetBall.x, ray.targetBall.y);
          c.lineTo(ray.targetBall.x + ray.targetDirX * 70, ray.targetBall.y + ray.targetDirY * 70);
          c.stroke();

          // Deflection line of cue ball (projected with follow, draw, and english)
          const spinFwd = this.cueSpin ? this.cueSpin.y * 32 : 0;
          const spinSide = this.cueSpin ? this.cueSpin.x * 24 : 0;
          const rayAimX = Math.cos(this.aimAngle);
          const rayAimY = Math.sin(this.aimAngle);
          const rayPerpX = -rayAimY;
          const rayPerpY = rayAimX;

          const defX = ray.cueDirX * 40 + rayAimX * spinFwd + rayPerpX * spinSide;
          const defY = ray.cueDirY * 40 + rayAimY * spinFwd + rayPerpY * spinSide;

          c.strokeStyle = 'rgba(255, 255, 255, 0.45)';
          c.lineWidth = 1.8;
          c.beginPath();
          c.moveTo(ray.gx, ray.gy);
          c.lineTo(ray.gx + defX, ray.gy + defY);
          c.stroke();
        }

        // Cue stick rendering
        this.renderCueStick(c);
      }

      // 5. Balls (renders visible and sinking balls)
      for (const b of this.balls) {
        if (!b.sunk || b.sinking) this.renderBall(c, b);
      }

      // 6. Ball-in-hand placement indicator
      if (this.ballInHand && !this.moving) {
        c.strokeStyle = '#ffd166';
        c.lineWidth = 2.5;
        c.setLineDash([4, 4]);
        U.circle(c, this.cueBall.x, this.cueBall.y, this.r * 2.2);
        c.stroke();
        c.setLineDash([]);
        U.text(c, 'DRAG / TAP TO PLACE', this.cueBall.x, this.cueBall.y - 24, { size: 12, color: '#ffd166' });
      }

      // 7. Left Power Bar Slider
      this.renderPowerSlider(c);

      // 8. Mini Cue Ball Spin Widget (GamePigeon style)
      this.renderSpinWidget(c);

      // 9. Expanded Spin Modal (renders on top of everything if open)
      this.renderSpinModal(c);
    }

    renderBall(c, b) {
      const r = (b.r || this.r) * (b.scale || 1);
      const { x, y, id, type } = b;
      c.save();
      if (b.alpha != null) c.globalAlpha = Math.max(0, Math.min(1, b.alpha));

      // Drop shadow
      c.fillStyle = 'rgba(0,0,0,0.32)';
      c.beginPath();
      c.ellipse(x + 1.5, y + 2.5, r * 0.95, r * 0.75, 0, 0, Math.PI * 2);
      c.fill();

      // 3D rolling surface displacement
      const rollAng = b.rollAngle || 0;
      const rollDir = b.rollDir || 0;
      const rollOffX = Math.cos(rollDir) * Math.sin(rollAng) * (r * 0.42);
      const rollOffY = Math.sin(rollDir) * Math.sin(rollAng) * (r * 0.42);
      const rollScale = Math.max(0.2, Math.cos(rollAng));

      if (type === 'cue') {
        U.ball(c, x, y, r, '#ffffff', { light: '#ffffff', dark: '#d0d4dc' });
        // Red dot on cue ball shows applied strike position & 3D roll
        c.save();
        U.circle(c, x, y, r);
        c.clip();
        c.fillStyle = '#ff2a5f';
        const spinOffX = (this.cueSpin ? this.cueSpin.x : 0) * (r * 0.55);
        const spinOffY = -(this.cueSpin ? this.cueSpin.y : 0) * (r * 0.55);
        U.circle(c, x + rollOffX + spinOffX, y + rollOffY + spinOffY, 2.3);
        c.fill();
        c.restore();
      } else if (type === 'eight') {
        U.ball(c, x, y, r, '#1b1b22', { light: '#555566', dark: '#0a0a0e' });
        c.save();
        U.circle(c, x, y, r);
        c.clip();
        c.save();
        c.translate(x + rollOffX, y + rollOffY);
        c.scale(rollScale, 1);
        c.fillStyle = '#fff';
        U.circle(c, 0, 0, r * 0.52);
        c.fill();
        U.text(c, '8', 0, 0, { size: 10, color: '#111', weight: 900, shadow: false });
        c.restore();
        c.restore();
      } else if (type === 'stripe' || (this.variant === '9ball' && id === 9)) {
        // Striped ball: white ball with colored center belt and rotating number badge
        U.ball(c, x, y, r, '#f5f5f7', { light: '#ffffff', dark: '#cfd2d8' });
        c.save();
        U.circle(c, x, y, r);
        c.clip();
        c.fillStyle = COLORS[id] || '#ffd166';
        c.fillRect(x - r, y - r * 0.45 + rollOffY * 0.5, r * 2, r * 0.9);

        c.save();
        c.translate(x + rollOffX, y + rollOffY);
        c.scale(rollScale, 1);
        c.fillStyle = '#fff';
        U.circle(c, 0, 0, r * 0.48);
        c.fill();
        U.text(c, String(id), 0, 0, { size: 9, color: '#111', weight: 900, shadow: false });
        c.restore();
        c.restore();
      } else {
        // Solid ball with rolling number badge
        const color = COLORS[id] || '#ffd166';
        U.ball(c, x, y, r, color);
        c.save();
        U.circle(c, x, y, r);
        c.clip();
        c.save();
        c.translate(x + rollOffX, y + rollOffY);
        c.scale(rollScale, 1);
        c.fillStyle = '#fff';
        U.circle(c, 0, 0, r * 0.48);
        c.fill();
        U.text(c, String(id), 0, 0, { size: 9, color: '#111', weight: 900, shadow: false });
        c.restore();
        c.restore();
      }

      c.restore();
    }

    renderCueStick(c) {
      c.save();
      const oppAngle = this.aimAngle + Math.PI;
      const pull = this.power * 50; // pull back distance
      const stickDist = this.r + 10 + pull;
      const stickLen = 220;

      // Strike tip offset on cue ball surface matching spin/English
      const perpAngle = this.aimAngle + Math.PI / 2;
      const strikeOffX = Math.cos(perpAngle) * (this.cueSpin.x * this.r * 0.6) - Math.cos(this.aimAngle) * (this.cueSpin.y * this.r * 0.6);
      const strikeOffY = Math.sin(perpAngle) * (this.cueSpin.x * this.r * 0.6) - Math.sin(this.aimAngle) * (this.cueSpin.y * this.r * 0.6);

      const sx = this.cueBall.x + strikeOffX + Math.cos(oppAngle) * stickDist;
      const sy = this.cueBall.y + strikeOffY + Math.sin(oppAngle) * stickDist;

      c.translate(sx, sy);
      c.rotate(oppAngle);

      // Cue stick shadow
      c.fillStyle = 'rgba(0,0,0,0.3)';
      c.fillRect(0, 4, stickLen, 4);

      // Wood cue shaft gradient
      const shaft = c.createLinearGradient(0, 0, stickLen, 0);
      shaft.addColorStop(0, '#f0d3a2'); // maple tip
      shaft.addColorStop(0.65, '#d9a764');
      shaft.addColorStop(0.7, '#3d2516'); // butt wrap
      shaft.addColorStop(1, '#1b120c');
      c.fillStyle = shaft;
      c.beginPath();
      c.moveTo(0, -2);
      c.lineTo(stickLen, -5);
      c.lineTo(stickLen, 5);
      c.lineTo(0, 2);
      c.closePath();
      c.fill();

      // White ferrule + blue chalk tip
      c.fillStyle = '#fff';
      c.fillRect(-4, -2.5, 4, 5);
      c.fillStyle = '#3d8bff';
      c.fillRect(-6, -2.5, 2, 5);

      c.restore();
    }

    renderPowerSlider(c) {
      const x = 18;
      const top = this.ty + 40;
      const h = this.th - 80;
      const w = 20;

      // Track background
      c.fillStyle = 'rgba(0,0,0,0.55)';
      U.rr(c, x, top, w, h, 10);
      c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.18)';
      c.lineWidth = 1.5;
      c.stroke();

      // Power fill gradient (yellow -> orange -> red)
      if (this.power > 0) {
        const fillH = h * this.power;
        const fg = c.createLinearGradient(0, top, 0, top + fillH);
        fg.addColorStop(0, '#ffd166');
        fg.addColorStop(0.5, '#ff9f43');
        fg.addColorStop(1, '#ff5d6c');
        c.fillStyle = fg;
        U.rr(c, x + 2, top + 2, w - 4, fillH, 8);
        c.fill();
      }

      // Slider handle
      const hy = top + h * this.power;
      c.save();
      c.shadowColor = this.power > 0 ? '#ff9f43' : 'rgba(0,0,0,0.4)';
      c.shadowBlur = this.power > 0 ? 12 : 6;
      c.fillStyle = '#ffffff';
      U.circle(c, x + w / 2, hy, 13);
      c.fill();
      c.fillStyle = '#1b1b22';
      U.circle(c, x + w / 2, hy, 4.5);
      c.fill();
      c.restore();

      // Power percentage & title - placed with vertical headroom above circular handle
      const pct = Math.round(this.power * 100);
      U.text(c, 'PULL', x + w / 2, top - 36, { size: 10, weight: 900, color: '#a9a3d1' });
      U.text(c, `${pct}%`, x + w / 2, top - 22, { size: 11, weight: 900, color: pct > 75 ? '#ff5d6c' : '#ffd166' });
    }

    /* ---------- Cue Ball Spin Widget & GamePigeon Modal ---------- */
    renderSpinWidget(c) {
      const sw = this.spinWidget;
      c.save();
      // Outer glow and badge background
      c.shadowColor = 'rgba(0,0,0,0.55)';
      c.shadowBlur = 10;
      c.fillStyle = '#181434';
      U.circle(c, sw.x, sw.y, sw.r + 3);
      c.fill();
      c.strokeStyle = (this.cueSpin.x !== 0 || this.cueSpin.y !== 0) ? '#ffd166' : 'rgba(255,255,255,0.25)';
      c.lineWidth = 1.6;
      c.stroke();
      c.restore();

      // Miniature 3D White Cue Ball
      const ballGrad = c.createRadialGradient(sw.x - 5, sw.y - 5, 2, sw.x, sw.y, sw.r);
      ballGrad.addColorStop(0, '#ffffff');
      ballGrad.addColorStop(0.75, '#e4e7ef');
      ballGrad.addColorStop(1, '#b4bccb');
      c.fillStyle = ballGrad;
      U.circle(c, sw.x, sw.y, sw.r);
      c.fill();

      // Subtle crosshair
      c.strokeStyle = 'rgba(0,0,0,0.22)';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(sw.x - sw.r * 0.7, sw.y); c.lineTo(sw.x + sw.r * 0.7, sw.y);
      c.moveTo(sw.x, sw.y - sw.r * 0.7); c.lineTo(sw.x, sw.y + sw.r * 0.7);
      c.stroke();

      // Red chalk strike dot
      const dotX = sw.x + this.cueSpin.x * (sw.r * 0.68);
      const dotY = sw.y - this.cueSpin.y * (sw.r * 0.68);
      c.fillStyle = '#ff2a5f';
      U.circle(c, dotX, dotY, 3.6);
      c.fill();
      c.strokeStyle = '#ffffff';
      c.lineWidth = 1;
      c.stroke();

      // Title & Tap prompt below
      U.text(c, 'SPIN', sw.x, sw.y + sw.r + 11, { size: 9, weight: 900, color: '#ffd166', shadow: false });
    }

    renderSpinModal(c) {
      if (!this.spinModalOpen) return;

      // Dark translucent backdrop
      c.fillStyle = 'rgba(10, 8, 25, 0.88)';
      c.fillRect(0, 0, this.W, this.H);

      const cx = this.W / 2;
      const cy = 350;
      const modalR = 75;

      // Modal container card
      c.save();
      c.shadowColor = 'rgba(0,0,0,0.7)';
      c.shadowBlur = 32;
      c.fillStyle = '#171333';
      U.rr(c, 24, 140, this.W - 48, 435, 24);
      c.fill();
      c.strokeStyle = 'rgba(255, 209, 102, 0.4)';
      c.lineWidth = 2;
      c.stroke();
      c.restore();

      // Header title & info
      U.text(c, 'CUE BALL ENGLISH & SPIN', cx, 178, { size: 16, weight: 900, color: '#ffd166' });
      U.text(c, 'Drag or tap red dot to set follow, draw & side spin', cx, 200, { size: 11, color: '#a9a3d1' });

      // Labels around the large ball
      U.text(c, '▲ TOP / FOLLOW', cx, cy - modalR - 16, { size: 11, weight: 900, color: '#3ee0b0' });
      U.text(c, '▼ BACK / DRAW', cx, cy + modalR + 18, { size: 11, weight: 900, color: '#ff5d6c' });
      U.text(c, '◄ LEFT', cx - modalR - 28, cy, { size: 11, weight: 900, color: '#4cc9f0' });
      U.text(c, 'RIGHT ►', cx + modalR + 32, cy, { size: 11, weight: 900, color: '#4cc9f0' });

      // Large 3D Cue Ball
      c.save();
      c.shadowColor = 'rgba(0,0,0,0.45)';
      c.shadowBlur = 20;
      const bg = c.createRadialGradient(cx - 20, cy - 20, 10, cx, cy, modalR);
      bg.addColorStop(0, '#ffffff');
      bg.addColorStop(0.7, '#e4e7ef');
      bg.addColorStop(1, '#b0b7c7');
      c.fillStyle = bg;
      U.circle(c, cx, cy, modalR);
      c.fill();
      c.strokeStyle = '#2b2a3a';
      c.lineWidth = 3;
      c.stroke();
      c.restore();

      // Concentric guide circles
      c.strokeStyle = 'rgba(0,0,0,0.12)';
      c.lineWidth = 1;
      U.circle(c, cx, cy, modalR * 0.35); c.stroke();
      U.circle(c, cx, cy, modalR * 0.70); c.stroke();

      // Crosshairs
      c.strokeStyle = 'rgba(0,0,0,0.22)';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(cx - modalR * 0.88, cy); c.lineTo(cx + modalR * 0.88, cy);
      c.moveTo(cx, cy - modalR * 0.88); c.lineTo(cx, cy + modalR * 0.88);
      c.stroke();

      // Red strike indicator dot
      const sx = cx + this.cueSpin.x * (modalR * 0.75);
      const sy = cy - this.cueSpin.y * (modalR * 0.75);

      c.save();
      c.shadowColor = '#ff2a5f';
      c.shadowBlur = 14;
      c.fillStyle = '#ff2a5f';
      U.circle(c, sx, sy, 11);
      c.fill();
      c.strokeStyle = '#ffffff';
      c.lineWidth = 2.5;
      c.stroke();
      c.restore();

      // Spin readouts
      const spinDesc = [];
      if (this.cueSpin.y > 0.1) spinDesc.push(`Top ${Math.round(this.cueSpin.y * 100)}%`);
      else if (this.cueSpin.y < -0.1) spinDesc.push(`Back ${Math.round(Math.abs(this.cueSpin.y) * 100)}%`);
      if (this.cueSpin.x > 0.1) spinDesc.push(`Right ${Math.round(this.cueSpin.x * 100)}%`);
      else if (this.cueSpin.x < -0.1) spinDesc.push(`Left ${Math.round(Math.abs(this.cueSpin.x) * 100)}%`);
      const statusText = spinDesc.length ? spinDesc.join(' · ') : 'Center Strike (No Spin)';
      U.text(c, statusText, cx, cy + modalR + 40, { size: 12, weight: 800, color: '#ffd166' });

      // Buttons: Reset & Done
      // Reset button: [cx - 110, cy + 95, 100, 36]
      c.fillStyle = 'rgba(255,255,255,0.1)';
      U.rr(c, cx - 110, cy + 95, 100, 36, 12);
      c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.2)';
      c.lineWidth = 1.5;
      c.stroke();
      U.text(c, 'RESET', cx - 60, cy + 113, { size: 12, weight: 800, color: '#fff' });

      // Done button: [cx + 10, cy + 95, 100, 36]
      const doneGrad = c.createLinearGradient(cx + 10, 0, cx + 110, 0);
      doneGrad.addColorStop(0, '#3ee0b0');
      doneGrad.addColorStop(1, '#2ec4b6');
      c.fillStyle = doneGrad;
      U.rr(c, cx + 10, cy + 95, 100, 36, 12);
      c.fill();
      U.text(c, 'DONE ✓', cx + 60, cy + 113, { size: 12, weight: 900, color: '#09211b' });
    }
  }

  // 8-Ball Pool
  A.register({
    id: '8ball',
    name: '8-Ball Pool',
    category: 'Pool',
    tag: 'Solids vs Stripes',
    icon: A.ICONS.pool,
    desc: 'Pocket all solids or stripes, call your shots, and sink the 8-ball to win.',
    rules: [
      'Drag to aim your cue stick with ghost-ball guidelines.',
      'Tap the SPIN cue ball button (top right) to set topspin (follow), backspin (draw), and side English.',
      'Pull back the power slider on the left to set shot power and shoot.',
      'First player to pocket an object ball claims Solids (1-7) or Stripes (9-15).',
      'Clear your full group before pocketing the 8-ball to win.',
      'Scratch or premature 8-ball pocket results in a foul or loss!'
    ],
    create: (stage, opts) => new PoolGame(stage, Object.assign({}, opts, { variant: '8ball', gameId: '8ball' }))
  });

  // 9-Ball Pool
  A.register({
    id: '9ball',
    name: '9-Ball Pool',
    category: 'Pool',
    tag: 'Rotation Billiards',
    icon: A.ICONS.nineball,
    desc: 'Strike the lowest numbered ball first on every shot. Legally pocket the 9-ball to win!',
    rules: [
      'Drag to aim with precise ghost-ball cue projection.',
      'Tap the SPIN cue ball button (top right) to control topspin, backspin & side English.',
      'Pull back the left slider to control power and strike.',
      'Always hit the lowest numbered ball remaining on the table first.',
      'Any legal shot that pockets the 9-ball (including combination shots) wins the match immediately!',
      'Scratch or failing to hit the lowest ball first gives opponent ball-in-hand.'
    ],
    create: (stage, opts) => new PoolGame(stage, Object.assign({}, opts, { variant: '9ball', gameId: '9ball' }))
  });
})(window.Arcade);
