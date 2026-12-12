// LabActions MoGraph Physics Kernel (Rust / wasm32-unknown-unknown)
// Deterministic step solver for clone collisions, floor bounce, and spherical field repulsion.

#[repr(C)]
#[derive(Clone, Copy)]
pub struct BodyState {
    pub px: f32,
    pub py: f32,
    pub pz: f32,
    pub vx: f32,
    pub vy: f32,
    pub vz: f32,
    pub radius: f32,
    pub mass: f32,
}

#[no_mangle]
pub extern "C" fn step_mograph_physics(
    bodies_ptr: *mut BodyState,
    count: usize,
    dt: f32,
    gravity_y: f32,
    floor_y: f32,
    restitution: f32,
    friction: f32,
    field_x: f32,
    field_y: f32,
    field_z: f32,
    field_radius: f32,
    field_strength: f32,
) {
    if bodies_ptr.is_null() || count == 0 {
        return;
    }
    let bodies = unsafe { core::slice::from_raw_parts_mut(bodies_ptr, count) };
    let clamped_dt = if dt > 0.033 { 0.033 } else if dt < 0.001 { 0.001 } else { dt };

    for body in bodies.iter_mut() {
        // Gravity
        body.vy += gravity_y * clamped_dt;

        // Spherical Field Repulsion
        if field_strength.abs() > 0.0001 && field_radius > 0.001 {
            let dx = body.px - field_x;
            let dy = body.py - field_y;
            let dz = body.pz - field_z;
            let dist_sq = dx * dx + dy * dy + dz * dz;
            if dist_sq < field_radius * field_radius && dist_sq > 0.00001 {
                let dist = dist_sq.sqrt();
                let falloff = 1.0 - (dist / field_radius);
                let force = field_strength * falloff * clamped_dt / body.mass.max(0.1);
                body.vx += (dx / dist) * force;
                body.vy += (dy / dist) * force;
                body.vz += (dz / dist) * force;
            }
        }

        // Integrate position
        body.px += body.vx * clamped_dt;
        body.py += body.vy * clamped_dt;
        body.pz += body.vz * clamped_dt;

        // Floor Collision
        let min_y = floor_y + body.radius;
        if body.py < min_y {
            body.py = min_y;
            if body.vy < 0.0 {
                body.vy = -body.vy * restitution;
                body.vx *= 1.0 - (friction * 0.2).min(0.95);
                body.vz *= 1.0 - (friction * 0.2).min(0.95);
            }
        }
    }

    // Pairwise Clone-to-Clone Impulse Resolution
    for i in 0..count {
        for j in (i + 1)..count {
            let dx = bodies[j].px - bodies[i].px;
            let dy = bodies[j].py - bodies[i].py;
            let dz = bodies[j].pz - bodies[i].pz;
            let min_dist = bodies[i].radius + bodies[j].radius;
            let dist_sq = dx * dx + dy * dy + dz * dz;
            if dist_sq < min_dist * min_dist && dist_sq > 0.000001 {
                let dist = dist_sq.sqrt();
                let nx = dx / dist;
                let ny = dy / dist;
                let nz = dz / dist;
                let overlap = (min_dist - dist) * 0.5;
                bodies[i].px -= nx * overlap;
                bodies[i].py -= ny * overlap;
                bodies[i].pz -= nz * overlap;
                bodies[j].px += nx * overlap;
                bodies[j].py += ny * overlap;
                bodies[j].pz += nz * overlap;

                let rel_vx = bodies[j].vx - bodies[i].vx;
                let rel_vy = bodies[j].vy - bodies[i].vy;
                let rel_vz = bodies[j].vz - bodies[i].vz;
                let sep_vel = rel_vx * nx + rel_vy * ny + rel_vz * nz;
                if sep_vel < 0.0 {
                    let impulse = -(1.0 + restitution) * sep_vel * 0.5;
                    bodies[i].vx -= nx * impulse;
                    bodies[i].vy -= ny * impulse;
                    bodies[i].vz -= nz * impulse;
                    bodies[j].vx += nx * impulse;
                    bodies[j].vy += ny * impulse;
                    bodies[j].vz += nz * impulse;
                }
            }
        }
    }
}
