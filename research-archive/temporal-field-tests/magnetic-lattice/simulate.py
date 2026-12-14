"""Integrate the planar seven-body ring and export its animation data.

Run python3 simulate.py with NumPy installed. Positions use the ring radius
as the length unit and the inverse gravity-only angular rate as the time unit.
"""
from dataclasses import dataclass
import json
from math import pi, sqrt, tau
from pathlib import Path

import numpy as np

G = 6.67430e-11
C = 299792458.0
MU_0 = 4e-7 * pi
DIPOLE_FORCE_FACTOR = 3 * MU_0 / (2 * pi)
COUNT = 7
LATTICE_MASS = 7.615178607309e24
CENTRAL_MASS_RATIO = 136.0
RADIUS_M = 300e6
LATTICE_RADIUS_M = 6371.0084e3
CENTRAL_RADIUS_M = 60e6
JUPITER_MOMENT = 1.56e27
CANCEL_FRACTION = 0.035
IDEAL_CAP_FRACTION = 0.05
NUDGE_FRACTION = 0.001
SMALLER_NUDGE_FRACTION = 0.0001
DURATION_ORBITS = 18
SAMPLES_PER_ORBIT = 48

angles = tau * np.arange(COUNT) / COUNT
nominal = np.stack([np.cos(angles), np.sin(angles)], axis=-1)
next_index = np.roll(np.arange(COUNT), -1)
mass_ratios = np.r_[np.ones(COUNT), CENTRAL_MASS_RATIO]
body_radii = np.r_[np.full(COUNT, LATTICE_RADIUS_M), CENTRAL_RADIUS_M] / RADIUS_M
contact_distances = body_radii[:, None] + body_radii[None, :]
pair_indices = np.triu_indices(COUNT + 1, 1)
gap_clock = np.array([np.cos(pi / COUNT), np.sin(pi / COUNT)])

sin_half_angle = np.sin(pi / COUNT)
neighbor_distance = 2 * sin_half_angle
neighbor_m = neighbor_distance * RADIUS_M
mass_factor = CENTRAL_MASS_RATIO + 0.25 * np.sum(1 / np.sin(pi * np.arange(1, COUNT) / COUNT))
angular_reference = sqrt(G * LATTICE_MASS * mass_factor / RADIUS_M**3)
period_seconds = tau / angular_reference
g = 1 / mass_factor
magnetic_ratio_at_nominal = (
    DIPOLE_FORCE_FACTOR * JUPITER_MOMENT**2 / (G * LATTICE_MASS**2 * neighbor_m**2)
)
ideal_moment = JUPITER_MOMENT * sqrt(IDEAL_CAP_FRACTION / magnetic_ratio_at_nominal)


@dataclass(frozen=True)
class Case:
    key: str
    label: str
    moment: float

    @property
    def nominal_cap_ratio(self):
        return magnetic_ratio_at_nominal * (self.moment / JUPITER_MOMENT)**2

    @property
    def nominal_fraction(self):
        return min(CANCEL_FRACTION, self.nominal_cap_ratio)

    @property
    def rotation(self):
        # Each of the two nearest neighbors contributes an outward component
        # equal to its repulsive force times sin(pi / COUNT).
        return sqrt(1 - 0.5 * g * self.nominal_fraction / sin_half_angle)


CASES = (
    Case('gravity', 'Gravity alone', 0),
    Case('jupiter', 'Jupiter-scale dipoles', JUPITER_MOMENT),
    Case('ideal', 'Idealized feedback', ideal_moment),
)


def perpendicular(vectors):
    return vectors[..., ::-1] * [-1, 1]


def all_positions(positions):
    # Solve for the central body's position from the system barycenter. The
    # central body can recoil, since the internal forces conserve momentum.
    return np.vstack([positions, -positions.sum(axis=0) / CENTRAL_MASS_RATIO])


def gaps(positions):
    offset = positions[next_index] - positions
    return offset, np.linalg.norm(offset, axis=1)


def magnetic_force(case, distance):
    # The controller requests a percentage of the mutual gravitational force.
    # Independent, perfectly aligned dipoles on each link set a force cap.
    requested = CANCEL_FRACTION * g / distance**2
    cap = case.nominal_cap_ratio * g * neighbor_distance**2 / distance**4
    return np.minimum(requested, cap)


def derivative(case, state):
    positions, velocities = state
    positions_all = all_positions(positions)
    delta = positions_all[None, :, :] - positions[:, None, :]
    distance_squared = np.sum(delta**2, axis=2)
    distance_squared[np.arange(COUNT), np.arange(COUNT)] = np.inf
    acceleration = g * np.sum(delta * (mass_ratios / distance_squared**1.5)[:, :, None], axis=1)
    if case.moment:
        offset, distance = gaps(positions)
        force = offset * (magnetic_force(case, distance) / distance)[:, None]
        acceleration += np.roll(force, 1, axis=0) - force
    acceleration += case.rotation**2 * positions - 2 * case.rotation * perpendicular(velocities)
    return np.array([velocities, acceleration])


def initial_state(nudge_fraction):
    positions = nominal.copy()
    positions[0] *= 1 + nudge_fraction
    positions -= (positions - nominal).sum(axis=0) / mass_ratios.sum()
    return np.array([positions, np.zeros_like(positions)])


def advance(case, state, dt):
    k1 = derivative(case, state)
    k2 = derivative(case, state + dt * k1 / 2)
    k3 = derivative(case, state + dt * k2 / 2)
    k4 = derivative(case, state + dt * k3)
    return state + (dt / 6) * (k1 + 2*k2 + 2*k3 + k4)


def clock_rate(case, distance):
    # The clock is held at a fixed position in the rotating frame. Report
    # lag directly to avoid subtracting nearly equal clock rates.
    potential_depth = G * LATTICE_MASS / RADIUS_M * np.sum(mass_ratios / distance)
    inertial_speed = case.rotation * angular_reference * RADIUS_M
    return float((potential_depth + 0.5 * inertial_speed**2) / C**2)


def closest_surface_gap(positions_all):
    offsets = positions_all[pair_indices[0]] - positions_all[pair_indices[1]]
    return np.min(np.linalg.norm(offsets, axis=1) - contact_distances[pair_indices])


def measure(case, positions, lag_rate):
    positions_all = all_positions(positions)
    _, distance = gaps(positions)
    relative_error = (distance - neighbor_distance) / neighbor_distance
    clearance = closest_surface_gap(positions_all)
    force = magnetic_force(case, distance)
    return dict(
        positions=positions_all.round(10).tolist(),
        errorPct=float(np.max(np.abs(relative_error)) * 100),
        minGapKm=float(np.min(distance) * RADIUS_M / 1000 - 2 * LATTICE_RADIUS_M / 1000),
        clearanceKm=float(clearance * RADIUS_M / 1000),
        maxForceN=float(np.max(force) * LATTICE_MASS * RADIUS_M * angular_reference**2),
        lagUsPerHour=None if lag_rate is None else float(lag_rate * 3600e6),
    )


def locate_contact(case, previous_state, dt):
    low, high = 0.0, dt
    for _ in range(20):
        middle = (low + high) / 2
        positions = all_positions(advance(case, previous_state, middle)[0])
        if closest_surface_gap(positions) > 0:
            low = middle
        else:
            high = middle
    return advance(case, previous_state, low), low


def run(case, steps_per_orbit, nudge_fraction):
    assert steps_per_orbit % SAMPLES_PER_ORBIT == 0
    stride = steps_per_orbit // SAMPLES_PER_ORBIT
    dt = tau / steps_per_orbit
    state = initial_state(nudge_fraction)
    frames = []
    clock_available = True
    elapsed_lag_us = 0.0
    last_lag_rate = None
    limit = DURATION_ORBITS * steps_per_orbit
    for step in range(limit + 1):
        positions_all = all_positions(state[0])
        contact = closest_surface_gap(positions_all) <= 0
        sample_dt = dt
        orbit = step / steps_per_orbit
        if contact:
            state, sample_dt = locate_contact(case, previous_state, dt)
            positions_all = all_positions(state[0])
            orbit = (step - 1 + sample_dt / dt) / steps_per_orbit
        clock_distance = np.linalg.norm(positions_all - gap_clock, axis=1)
        clock_available = clock_available and bool(np.all(clock_distance > body_radii))
        lag_rate = clock_rate(case, clock_distance) if clock_available else None
        if lag_rate is not None and last_lag_rate is not None:
            elapsed_lag_us += 0.5 * (lag_rate + last_lag_rate) * (sample_dt / angular_reference) * 1e6
        last_lag_rate = lag_rate
        if step % stride == 0 or contact:
            frame = measure(case, state[0], lag_rate)
            frame['orbit'] = orbit
            frame['elapsedLagUs'] = elapsed_lag_us if clock_available else None
            frames.append(frame)
        if contact or step == limit:
            break
        previous_state = state
        state = advance(case, state, dt)
    return dict(
        key=case.key, label=case.label, momentAm2=case.moment, contact=bool(contact),
        rotation=case.rotation, nominalFraction=case.nominal_fraction, frames=frames,
    )


def linear_growth(case):
    """Largest real part of the planar rotating-frame linearization."""
    equilibrium = np.array([nominal, np.zeros_like(nominal)])
    assert np.max(np.abs(derivative(case, equilibrium))) < 1e-12
    h = 1e-6
    perturbations = np.eye(equilibrium.size).reshape((-1, *equilibrium.shape)) * h
    jacobian = np.stack([
        ((derivative(case, equilibrium + shift) - derivative(case, equilibrium - shift)) / (2*h)).ravel()
        for shift in perturbations
    ], axis=1)
    return float(np.max(np.linalg.eigvals(jacobian).real))


def compare(coarse, fine):
    # Compare matching output times before a close encounter makes the
    # fixed-step result harder to resolve.
    max_difference = 0
    for a, b in zip(coarse['frames'], fine['frames']):
        if a['orbit'] != b['orbit'] or a['orbit'] > 12 or max(a['errorPct'], b['errorPct']) >= 5:
            break
        position_difference = np.array(a['positions']) - b['positions']
        max_difference = max(max_difference, np.max(np.linalg.norm(position_difference, axis=1)))
    return float(max_difference * RADIUS_M / 1000)


def summarize(run_data):
    frames = run_data['frames']
    before_contact = frames[:-1] if run_data['contact'] else frames
    errors = [sample['errorPct'] for sample in before_contact]
    first_five = next((frame['orbit'] for frame in frames if frame['errorPct'] >= 5), None)
    clock_lags = [frame['lagUsPerHour'] for frame in before_contact if frame['lagUsPerHour'] is not None]
    return dict(
        maxErrorPct=max(errors), firstOverFiveOrbits=first_five,
        endOrbits=frames[-1]['orbit'], initialLagUsPerHour=clock_lags[0],
        minLagUsPerHour=min(clock_lags), maxLagUsPerHour=max(clock_lags),
    )


def run_experiment(nudge_fraction):
    results = []
    for case in CASES:
        coarse = run(case, 384, nudge_fraction)
        result = run(case, 768, nudge_fraction)
        result['convergenceKm'] = compare(coarse, result)
        result['coarseEndOrbits'] = coarse['frames'][-1]['orbit']
        result['linearGrowthPerOrbit'] = tau * linear_growth(case)
        result['summary'] = summarize(result)
        results.append(result)
        print(f'{nudge_fraction * RADIUS_M / 1000:g} km', case.label, result['summary'],
              'contact:', result['contact'], 'step check km:', result['convergenceKm'],
              'linear growth / orbit:', result['linearGrowthPerOrbit'], flush=True)
    return results


def main():
    package = dict(
        bodyCount=COUNT, latticeMassKg=LATTICE_MASS, centralMassRatio=CENTRAL_MASS_RATIO,
        radiusKm=RADIUS_M / 1000, periodHours=period_seconds / 3600, nominal=nominal.tolist(),
        latticeRadiusFraction=LATTICE_RADIUS_M / RADIUS_M, centralRadiusFraction=CENTRAL_RADIUS_M / RADIUS_M,
        clock=gap_clock.tolist(), jupiterMomentAm2=JUPITER_MOMENT,
        idealMomentAm2=ideal_moment, jupiterForceRatio=magnetic_ratio_at_nominal,
        neighborDistanceKm=neighbor_m / 1000, nudgeKm=NUDGE_FRACTION * RADIUS_M / 1000,
        smallerNudgeKm=SMALLER_NUDGE_FRACTION * RADIUS_M / 1000,
        cancelFraction=CANCEL_FRACTION,
        cases=run_experiment(NUDGE_FRACTION), smallerCases=run_experiment(SMALLER_NUDGE_FRACTION),
    )
    output = Path(__file__).with_name('simulation-data.js')
    output.write_text('const ringExperiment = ' + json.dumps(package, separators=(',', ':'), allow_nan=False) + ';\n')


if __name__ == '__main__':
    main()
