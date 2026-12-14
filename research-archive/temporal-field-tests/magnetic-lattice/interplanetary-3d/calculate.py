"""Shared Newtonian model for the 3D view and its Blender scene."""
from itertools import combinations, product
import json
from math import acos, cos, pi, sin, sqrt
from pathlib import Path

G = 6.67430e-11
C = 299792458
AU = 149597870700
YEAR = 365.25 * 86400
OUTWARD_PROBE_GAP_M = 500_000_000
MAX_ENVELOPE_FRACTION = .05  # Each cluster radius is at most 1/20 of a site gap.
FAR_PROBE = (2.0, 0.0, 0.0)
FRAME_COUNT = 192
FOLDER = Path(__file__).resolve().parent

def length(vector):
    return sqrt(sum(x*x for x in vector))


def subtract(a, b):
    return tuple(x-y for x,y in zip(a,b))


def scale(vector, factor):
    return tuple(x*factor for x in vector)


def dot(a, b):
    return sum(x*y for x,y in zip(a,b))


def load_ring():
    source = (FOLDER.parent / 'simulation-data.js').read_text()
    return json.loads(source[source.index('{'):source.rindex('}')+1])


def positions_on_shell():
    sites = []
    for first, second in [(0,1), (1,2), (2,0)]:
        for a,b in product((-1,1), repeat=2):
            site = [0.0,0.0,0.0]
            site[first], site[second] = a/sqrt(2), b/sqrt(2)
            sites.append(tuple(site))
    return sites


def natural_orbit_test(sites, radius_au, mass_factor, primary_ratio):
    import numpy as np

    # Coordinates in ring radii and time in inverse mean-motion units.
    # The central body recoils so the total center of mass stays at zero.
    nominal = np.array(sites)
    count = len(sites)
    weights = np.r_[np.ones(count), primary_ratio]
    spacing = 2 * sin(pi / count)
    frame_axis = np.array([0., 0., 1.])

    def derivative(state):
        p, v = state
        full = np.vstack([p, -p.sum(axis=0)/primary_ratio])
        offset = full[None,:,:] - p[:,None,:]
        distance2 = np.sum(offset**2,axis=-1)
        distance2[np.arange(count),np.arange(count)] = np.inf
        gravity = np.sum(offset*(weights/distance2**1.5)[:,:,None],axis=1)/mass_factor
        return np.array([v, gravity + p*[1,1,0] - 2*np.cross(frame_axis,v)])

    assert np.max(np.abs(derivative(np.array([nominal,np.zeros_like(nominal)])))) < 1e-12

    def run(steps_per_orbit):
        p = nominal.copy()
        p[0] += np.array([300e3,0,300e3])/(radius_au*AU)
        p -= (p-nominal).sum(axis=0)/(primary_ratio+count)
        state = np.array([p,np.zeros_like(p)])
        dt = 2*pi/steps_per_orbit
        worst = 0.
        for _ in range(18*steps_per_orbit):
            k1 = derivative(state)
            k2 = derivative(state + dt*k1/2)
            k3 = derivative(state + dt*k2/2)
            k4 = derivative(state + dt*k3)
            state += dt*(k1+2*k2+2*k3+k4)/6
            neighbor_distances = np.linalg.norm(np.roll(state[0],-1,axis=0)-state[0],axis=-1)
            worst = max(worst,float(np.max(np.abs(neighbor_distances/spacing-1))))
        return worst*100,state[0]

    coarse, coarse_position = run(288)
    refined, refined_position = run(576)
    return {'orbits':18,'nudgeKm':300,'maxSpacingErrorPct':refined,
            'errorRefinementPct':abs(refined-coarse),
            'positionRefinementKm':float(np.max(np.linalg.norm(refined_position-coarse_position,axis=1)))*radius_au*AU/1000}


def natural_orbit(cluster_mass, envelope, count):
    # Maxwell-ring relative equilibrium. Same twelve assemblies and neighbor
    # spacing, with a new central primary and a planar geometry.
    primary_ratio = 1000
    primary_mass = primary_ratio * cluster_mass
    primary_radius = 350e6
    orbital_radius = AU/(2*sin(pi/count))
    sites = [(cos(2*pi*i/count),sin(2*pi*i/count),0.) for i in range(count)]
    mass_factor = primary_ratio + sum(1/(4*sin(pi*j/count)) for j in range(1,count))
    period = 2*pi*sqrt(orbital_radius**3/(G*cluster_mass*mass_factor))
    lag_coefficient = 3600e9*G/C**2
    frames = []
    for i in range(FRAME_COUNT+1):
        angle = 2*pi*i/FRAME_COUNT
        positions = [scale((cos(2*pi*k/count+angle),sin(2*pi*k/count+angle),0),orbital_radius)
                     for k in range(count)]
        near = scale((cos(angle),sin(angle),0),orbital_radius+OUTWARD_PROBE_GAP_M)
        far = scale(FAR_PROBE,AU)
        def lag(probe):
            distances = [length(subtract(probe,position)) for position in positions]
            assert min(distances) > envelope and length(probe) > primary_radius
            depth = primary_mass/length(probe) + sum(cluster_mass/d for d in distances)
            return lag_coefficient*depth
        frames.append(dict(years=(period/YEAR)*i/FRAME_COUNT,nearNsHour=lag(near),farNsHour=lag(far)))
    total_rs = 2*G*(primary_mass+count*cluster_mass)/C**2
    return {
        'sites':sites, 'edges':[(i,(i+1)%count) for i in range(count)],
        'radiusAU':orbital_radius/AU, 'spacingAU':1.0, 'periodYears':period/YEAR,
        'primaryMassRatio':primary_ratio,'primaryRadiusAU':primary_radius/AU,
        'primaryCompactness':2*G*primary_mass/(primary_radius*C**2),
        'totalSchwarzschildM':total_rs,'compactness':total_rs/(orbital_radius+envelope),
        'frames':frames, 'perturbation':natural_orbit_test(sites,orbital_radius/AU,mass_factor,primary_ratio),
    }


def calculate():
    ring = load_ring()
    unit_mass = ring['latticeMassKg']
    ratio = ring['centralMassRatio']
    ring_radius = ring['radiusKm'] * 1000
    core_radius = ring['centralRadiusFraction'] * ring_radius
    planet_radius = ring['latticeRadiusFraction'] * ring_radius
    envelope = ring_radius + planet_radius
    initial_radius = AU
    minimum_radius = envelope / MAX_ENVELOPE_FRACTION
    sites = positions_on_shell()
    edges = [(i,j) for i,j in combinations(range(len(sites)),2)
             if abs(length(subtract(sites[i],sites[j]))-1)<1e-12]
    assert len(sites) == 12 and len(edges) == 24
    cluster_mass = unit_mass * (ratio + len(ring['nominal']))
    total_mass = cluster_mass * len(sites)
    total_rs = 2*G*total_mass/C**2

    # Direct vector sum for every site. The common radial coefficient reduces
    # Newton's twelve-body equations to one radius for this symmetric release.
    coefficients = []
    for i, site in enumerate(sites):
        offsets = [subtract(other,site) for j,other in enumerate(sites) if i!=j]
        acceleration = tuple(sum(delta[k]/length(delta)**3 for delta in offsets) for k in range(3))
        inward = -dot(acceleration,site)
        assert length(subtract(acceleration,scale(site,-inward))) < 1e-12
        coefficients.append(inward)
    shape_coefficient = coefficients[0]
    assert max(coefficients)-min(coefficients) < 1e-12
    mu = G * cluster_mass * shape_coefficient
    timescale = sqrt(initial_radius**3/(2*mu))
    cutoff_angle = acos(sqrt(minimum_radius/initial_radius))

    def physical_time(angle):
        return timescale * (angle + sin(2*angle)/2)

    end_time = physical_time(cutoff_angle)
    core_compactness = 2*G*unit_mass*ratio/(core_radius*C**2)
    planet_compactness = 2*G*unit_mass/(planet_radius*C**2)

    def position_sources(radius):
        sources = []
        for site in sites:
            center = scale(site,radius)
            orientation = 1 if next(v for v in site if v) > 0 else -1
            sources.append((center,unit_mass*ratio,core_radius))
            for x,y in ring['nominal']:
                sources.append(((center[0]+orientation*ring_radius*x,
                                 center[1]+orientation*ring_radius*y,center[2]),unit_mass,planet_radius))
        return sources

    def lag(probe, sources):
        potential = 0.0
        for center, mass, body_radius in sources:
            radius = length(subtract(center,probe))
            assert radius > body_radius
            potential += G*mass/radius
        return 3600e9*potential/C**2

    def snapshot(radial_distance, seconds):
        sources = position_sources(radial_distance)
        near_position = scale(sites[0],radial_distance+OUTWARD_PROBE_GAP_M)
        return {
            'years':seconds/YEAR, 'spacingAU':radial_distance/AU,
            'compactness':total_rs/(radial_distance+envelope),
            'centerNsHour':lag((0,0,0),sources),
            'nearNsHour':lag(near_position,sources),
            'farNsHour':lag(scale(FAR_PROBE,AU),sources),
        }

    # Sample uniformly in physical time. The inverse of t(eta) is monotone.
    history = []
    for i in range(FRAME_COUNT+1):
        seconds = end_time*i/FRAME_COUNT
        low, high = 0.0, cutoff_angle
        for _ in range(52):
            middle = (low + high)/2
            if physical_time(middle)<seconds:
                low = middle
            else:
                high = middle
        history.append(snapshot(initial_radius*cos((low+high)/2)**2,seconds))
    assert min(frame['spacingAU'] for frame in history) >= minimum_radius/AU-1e-12
    assert all(a['spacingAU']>=b['spacingAU'] and a['centerNsHour']<=b['centerNsHour']
               for a,b in zip(history,history[1:]))

    aggregate_moment = (len(ring['nominal'])+1) * ring['jupiterMomentAm2']
    magnetic_upper = sum(6e-7*aggregate_moment**2/(AU*length(subtract(sites[0],site)))**4 for site in sites[1:])
    holding_force = cluster_mass * mu / AU**2
    return {
        'sites':sites, 'edges':edges, 'ring':ring['nominal'], 'nearDirection':sites[0],
        'nearGapAU':OUTWARD_PROBE_GAP_M/AU, 'farPosition':FAR_PROBE,
        'radiusAU':1.0, 'actualRingRadiusAU':ring_radius/AU, 'clusterEnvelopeAU':envelope/AU,
        'totalSchwarzschildM':total_rs, 'coreCompactness':core_compactness,
        'planetCompactness':planet_compactness, 'holdingForceN':holding_force,
        'magneticSupportRatio':magnetic_upper/holding_force, 'shapeCoefficient':shape_coefficient,
        'frames':history, 'natural':natural_orbit(cluster_mass,envelope,len(sites)),
    }


if __name__ == '__main__':
    model = calculate()
    path = FOLDER / 'lattice-data.js'
    path.write_text('const latticeTest = '+json.dumps(model,separators=(',',':'))+';\n')
    print('Initial:', model['frames'][0])
    print('At cutoff:', model['frames'][-1])
    print({k:model[k] for k in ('totalSchwarzschildM','coreCompactness','holdingForceN','magneticSupportRatio','shapeCoefficient')})
    print('Natural orbit:', {k:v for k,v in model['natural'].items() if k not in ('frames','sites','edges')})
