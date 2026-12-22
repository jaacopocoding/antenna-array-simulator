<div align="center">

<img src="docs/logo.svg" width="88" alt="">

# Antenna Array Simulator

### [Open the simulator](https://jaacopocoding.github.io/antenna-array-simulator/)

<p><img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&amp;logoColor=white" alt="TypeScript"> <img src="https://img.shields.io/badge/Vite-646CFF?logo=vite&amp;logoColor=white" alt="Vite"> <img src="https://img.shields.io/badge/Plotly.js-3F4F75?logo=plotly&amp;logoColor=white" alt="Plotly.js"> <img src="https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&amp;logoColor=white" alt="Vitest"></p>

<img src="docs/beam-scan.gif" width="900" alt="Beam scan of a linear array: the 3D pattern goes from an end-fire lobe to a cone, a broadside disc and back, next to the animated radiated field">

<sub>Beam scan of a linear array along z: 8 isotropic elements, d = 0.4λ, with the main beam at an angle α from the array axis.</sub>

</div>

An interactive web app that computes the far-field radiation patterns of dipoles, linear arrays and planar arrays from analytical formulas. Every metric can be expanded to show its formula and source, with the current numbers substituted where a closed form applies.

[Features](#features) · [A look inside](#a-look-inside) · [Getting started](#getting-started) · [How it works](#how-it-works) · [Verification](#verification) · [References](#references)

## Features

| Area | What it covers |
|---|---|
| **Elements** | Isotropic radiator, Hertzian dipole, half-wave dipole, oriented along x, y or z |
| **Linear arrays** | Beam steering and scan, ψ space with the visible range, grating-lobe limit |
| **Planar arrays** | M×N grid, steering to (θ₀, φ₀), u-v map with grating lobes |
| **Tapering** | Uniform, binomial and Dolph-Chebyshev, with sidelobe level and taper efficiency |
| **Parameters** | Directivity, HPBW, FNBW, gain, effective area, radiation resistance |
| **Link budget** | Friis equation with polarization mismatch, received power vs. distance, maximum range |
| **Views** | Principal-plane cuts, 3D pattern, animated field, comparison with a reference configuration |
| **Export** | PNG for the plots, CSV for cuts, u-v map and parameters |

## A look inside

### 1. Set up the antenna

Choose the element, the array and the taper in the sidebar, or start from one of the presets. Key figures and polar cuts update as you move the sliders.

<img src="docs/overview.jpg" width="100%" alt="Sidebar with the parameters, key figures and polar patterns of eight collinear half-wave dipoles">

### 2. See where it radiates

Rotate and zoom the 3D pattern, with the array elements (not to scale) and the direction of the receiver.

<img src="docs/pattern-3d.jpg" width="100%" alt="3D pattern of an 8×8 planar array steered to (35°, 20°)">

### 3. Read the formula behind every value

Each card opens to show the general formula, the current numbers or the numerical method used, and the source.

<img src="docs/formulas.jpg" width="100%" alt="Metric cards of a Chebyshev array with their formulas, substituted values and sources">

### 4. Compare two designs

Set a configuration as reference and change the parameters. Here a Dolph-Chebyshev array (solid) is compared with the uniform one (dashed), in dB: the sidelobes go down and the main beam gets wider.

<img src="docs/compare.jpg" width="100%" alt="Polar cuts in dB of a Chebyshev array, with the uniform array as a dashed reference">

### 5. Find the grating lobes

The ψ space shows which part of the array factor is actually radiated. For planar arrays, the u-v map marks the replicas that enter the visible circle.

<table>
  <tr>
    <td width="50%"><img src="docs/psi-space.jpg" alt="ψ space of a broadside array with d = λ: two grating lobes at the edges of the visible range"></td>
    <td width="50%"><img src="docs/uv-map.jpg" alt="u-v map of an 8×8 array with d = 0.7λ steered to 40°: main lobe and one grating lobe"></td>
  </tr>
  <tr>
    <td align="center"><sub>Linear array, d = λ: grating lobes at ψ = ±2π</sub></td>
    <td align="center"><sub>8×8 array, d = 0.7λ, steered to θ₀ = 40°</sub></td>
  </tr>
</table>

### 6. Check the link

Received power against distance from the Friis equation, with the near-field region, the receiver sensitivity and the maximum range.

<img src="docs/link-budget.jpg" width="100%" alt="Received power vs. distance at 2.4 GHz for two half-wave dipoles, with the receiver rotated by 45°">

## Getting started

The app runs in the browser at [jaacopocoding.github.io/antenna-array-simulator](https://jaacopocoding.github.io/antenna-array-simulator/), with nothing to install. To run it locally you need Node.js 22.12+, 24 or 26+.

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

| Command | Description |
|---|---|
| `npm run dev` | Development server |
| `npm test` | Unit tests |
| `npm run typecheck` | Type checking |
| `npm run build` | Type checking and production build in `dist/` |

## How it works

The total pattern is the element pattern multiplied by the array factor. For a linear array of $N$ elements with spacing $d$ and amplitudes $a_n$, steered to $\alpha_{\max}$, with $\alpha$ measured from the array axis:

```math
|E(\theta,\varphi)| = |E_{\mathrm{el}}(\theta,\varphi)|\,\left|\sum_{n=0}^{N-1} a_n\, e^{jn\psi}\right|,
\qquad
\psi = kd\,(\cos\alpha - \cos\alpha_{\max})
```

The link budget uses the Friis equation, with the polarization loss factor (PLF) between the two antennas:

```math
P_r = P_t\, G_t\, G_r\, \mathrm{PLF} \left(\frac{\lambda}{4\pi R}\right)^2
```

### Limitations

- Far field only, with identical and equally oriented elements.
- Mutual coupling is not modeled, so the radiation resistance is given for isolated dipoles only.
- Planar arrays have no ground plane and radiate towards both z > 0 and z < 0.
- The radiated-field view is a scalar sum of spherical waves. It does not include the reactive near field.

Arbitrary geometries, input impedance and coupling require a full-wave solver such as NEC2.

## Verification

Directivity is integrated numerically over the sphere, and the physics functions are tested against known results, including:

| Case | Expected |
|---|---|
| Hertzian dipole | D = 1.5 (1.76 dBi), HPBW = 90° |
| Half-wave dipole | D ≈ 1.64 (2.15 dBi), HPBW ≈ 78°, R<sub>rad</sub> ≈ 73 Ω |
| Uniform array, N = 30 | SLL ≈ −13.23 dB (−13.26 dB for large N) |
| Dolph-Chebyshev, N = 5, −20 dB | Weights 1 : 1.6085 : 1.9319 : 1.6085 : 1 |
| Parallel half-wave dipoles, 2.4 GHz, 1 km, 20 dBm | P<sub>r</sub> ≈ −75.8 dBm |

## Project structure

```
src/physics/   Pure functions: patterns, array factors, tapering, directivity, link budget
src/ui/        State, metrics, controls and Plotly charts
tests/         Unit tests (Vitest)
```

The physics code does not depend on the user interface. Array geometry is in wavelengths, angles are in radians, and the link budget uses metres, hertz and dBm; degrees appear only in the interface.

Built with TypeScript, Vite, Plotly.js and Vitest.

## References

- C. A. Balanis, *Antenna Theory: Analysis and Design*, Wiley.
- University lecture slides on antenna arrays, cited by page number and not included in this repository.
