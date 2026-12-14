// Generate orbit-samples.js with a C++17 compiler. Newtonian point-mass
// integration in units of the reference radius and sqrt(R^3 / G M_primary).
#include <algorithm>
#include <array>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <limits>
#include <string>
#include <vector>

using Vec = std::array<double, 3>;
constexpr double tau = 6.283185307179586;
constexpr int frame_count = 480;

Vec add(Vec a, Vec b) { return {a[0]+b[0], a[1]+b[1], a[2]+b[2]}; }
Vec mul(Vec a, double k) { return {a[0]*k, a[1]*k, a[2]*k}; }
Vec sub(Vec a, Vec b) { return add(a,mul(b,-1)); }
double dot(Vec a, Vec b) { return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]; }
double norm(Vec a) { return std::sqrt(dot(a,a)); }
Vec orient(Vec p, double node, double inclination) {
  double x=p[0], y=p[1]*std::cos(inclination);
  return {std::cos(node)*x-std::sin(node)*y,std::sin(node)*x+std::cos(node)*y,p[1]*std::sin(inclination)};
}

struct State {
  std::vector<Vec> p,v,a;
  std::vector<double> mass,radius;
  double shortest=std::numeric_limits<double>::infinity(),longest=0;
};

State initial(int count, const std::string& mode) {
  const bool large=count==12, stagger=mode=="wide";
  const double m=large?.001:.005, radius=large?306371008.4/289000893733.9654:6371008.4/300e6;
  const double core=large?350e6/289000893733.9654:.2;
  const double inclination=mode=="flat"?0:12*tau/360;
  State s;
  s.p.push_back({0,0,0});s.v.push_back({0,0,0});s.mass.push_back(1);s.radius.push_back(core);
  double neighbor=0;
  for(int j=1;j<count;j++)neighbor+=1/(4*std::sin(tau*j/(2*count)));
  const double ratio=large?1.68:1.95;
  const double first=std::max(1/std::pow(ratio,(count-1)/2.),(core+radius)*1.45);
  for(int i=0;i<count;i++) {
    const double r=stagger?first*std::pow(ratio,i):1;
    const double phase=tau*i/count, node=2*phase, u=phase-node;
    const double v=std::sqrt((stagger?1+m*i:1+m*neighbor)/r);
    const double period=tau*r/v;
    s.shortest=std::min(s.shortest,period);s.longest=std::max(s.longest,period);
    s.p.push_back(orient({r*std::cos(u),r*std::sin(u),0},node,inclination));
    s.v.push_back(orient({-v*std::sin(u),v*std::cos(u),0},node,inclination));
    s.mass.push_back(m);s.radius.push_back(radius);
  }
  // A 300 km displacement in both radius and height, using the lab scales.
  const double nudge=300e3/(large?289000893733.9654:300e6);
  s.p[1]=add(s.p[1],{nudge,0,nudge});
  Vec barycenter{0,0,0}, common_velocity{0,0,0};
  for(int i=1;i<=count;i++) {
    barycenter=add(barycenter,mul(s.p[i],m/(1+count*m)));
    common_velocity=add(common_velocity,mul(s.v[i],m/(1+count*m)));
  }
  for(int i=0;i<=count;i++) {
    s.p[i]=sub(s.p[i],barycenter);s.v[i]=sub(s.v[i],common_velocity);
  }
  s.a.resize(count+1);
  return s;
}

void force(State& s) {
  std::fill(s.a.begin(),s.a.end(),Vec{0,0,0});
  for(size_t i=0;i<s.p.size();i++)for(size_t j=i+1;j<s.p.size();j++) {
    const Vec d=sub(s.p[j],s.p[i]);
    const double sq=dot(d,d), inv=1/(sq*std::sqrt(sq));
    s.a[i]=add(s.a[i],mul(d,s.mass[j]*inv));
    s.a[j]=sub(s.a[j],mul(d,s.mass[i]*inv));
  }
}

void leapfrog(State& s, double dt) {
  for(size_t i=0;i<s.v.size();i++) {
    s.v[i]=add(s.v[i],mul(s.a[i],dt/2));s.p[i]=add(s.p[i],mul(s.v[i],dt));
  }
  force(s);
  for(size_t i=0;i<s.v.size();i++)s.v[i]=add(s.v[i],mul(s.a[i],dt/2));
}

double energy(const State& s) {
  double e=0;
  for(size_t i=0;i<s.p.size();i++) {
    e+=s.mass[i]*dot(s.v[i],s.v[i])/2;
    for(size_t j=i+1;j<s.p.size();j++)e-=s.mass[i]*s.mass[j]/norm(sub(s.p[i],s.p[j]));
  }
  return e;
}

struct Run {
  double orbits=0,visual=0,drift=0,radial=0,gap=std::numeric_limits<double>::infinity(),error=0;
  bool contact=false;
  std::vector<std::vector<Vec>> frames;
};

Run integrate(int count,const std::string& mode,int resolution,bool frames) {
  State s=initial(count,mode);force(s);
  const double initial_energy=energy(s);
  const double end=s.longest*(mode=="wide"?8:24), dt=s.shortest/resolution;
  const double weight=1/(2-std::cbrt(2.));
  std::vector<double> origin(count),separation(count);
  for(int j=1;j<=count;j++) {
    origin[j-1]=norm(sub(s.p[j],s.p[0]));
    separation[j-1]=norm(sub(s.p[j],s.p[j%count+1]));
  }
  Run out;
  const int record_every=std::max(1,4*resolution/frame_count);
  const auto step_count=static_cast<long long>(std::ceil(end/dt));
  for(long long step=0;step<=step_count;step++) {
    if(frames&&step%record_every==0&&out.frames.size()<=frame_count) {
      out.frames.push_back(s.p);out.visual=step*dt;
    }
    for(int i=0;i<=count;i++) {
      if(i>0) {
        const double r=norm(sub(s.p[i],s.p[0]));
        out.radial=std::max(out.radial,std::abs(r/origin[i-1]-1));
        if(mode!="wide")out.drift=std::max(out.drift,std::abs(norm(sub(s.p[i],s.p[i%count+1]))/separation[i-1]-1));
      }
      for(int j=i+1;j<=count;j++) {
        const double gap=norm(sub(s.p[i],s.p[j]))-s.radius[i]-s.radius[j];
        out.gap=std::min(out.gap,gap);
      }
    }
    if(step%resolution==0 || out.gap<=0 || step==step_count)out.error=std::max(out.error,std::abs(energy(s)/initial_energy-1));
    out.orbits=step*dt/s.longest;
    if(out.gap<=0) {out.contact=true;break;}
    if(step==step_count)break;
    leapfrog(s,dt*weight);leapfrog(s,dt*(1-2*weight));leapfrog(s,dt*weight);
  }
  return out;
}

Run integrate_nested(int resolution,bool frames) {
  const State outer=initial(12,"tilted");
  const double outer_radius=289000893733.9654,inner_radius=300e6/outer_radius;
  const double inner_primary=.001*200/207,planet=.001/207;
  double neighbors=0;
  for(int j=1;j<7;j++)neighbors+=1/(4*std::sin(tau*j/14));
  const double velocity=std::sqrt((inner_primary+planet*neighbors)/inner_radius);
  const double period=tau*inner_radius/velocity,dt=period/resolution,weight=1/(2-std::cbrt(2.));
  State s;
  s.p.push_back(outer.p[0]);s.v.push_back(outer.v[0]);s.mass.push_back(1);s.radius.push_back(outer.radius[0]);
  for(int ring=1;ring<=12;ring++) {
    s.p.push_back(outer.p[ring]);s.v.push_back(outer.v[ring]);
    s.mass.push_back(inner_primary);s.radius.push_back(60e6/outer_radius);
    const double node=tau*ring/12;
    for(int i=0;i<7;i++) {
      const double angle=tau*i/7;
      const Vec p=orient({inner_radius*std::cos(angle),inner_radius*std::sin(angle),0},node,tau/30);
      const Vec v=orient({-velocity*std::sin(angle),velocity*std::cos(angle),0},node,tau/30);
      s.p.push_back(add(outer.p[ring],p));s.v.push_back(add(outer.v[ring],v));
      s.mass.push_back(planet);s.radius.push_back(6371008.4/outer_radius);
    }
  }
  const double nudge=300e3/outer_radius;
  s.p[2]=add(s.p[2],{nudge,0,nudge});
  s.a.resize(s.p.size());force(s);
  const double initial_energy=energy(s), nominal=2*inner_radius*std::sin(tau/14);
  const int record_every=std::max(1,4*resolution/frame_count);
  Run out;
  for(int step=0;step<=24*resolution;step++) {
    if(frames&&step%record_every==0&&out.frames.size()<=frame_count) {
      out.frames.push_back(s.p);out.visual=step*dt;
    }
    for(size_t i=0;i<s.p.size();i++)for(size_t j=i+1;j<s.p.size();j++) {
      const double clearance=norm(sub(s.p[i],s.p[j]))-s.radius[i]-s.radius[j];
      out.gap=std::min(out.gap,clearance);
    }
    for(int ring=0;ring<12;ring++) {
      const int center=1+8*ring;
      for(int i=0;i<7;i++) {
        const int body=center+1+i, next=center+1+(i+1)%7;
        out.radial=std::max(out.radial,std::abs(norm(sub(s.p[body],s.p[center]))/inner_radius-1));
        out.drift=std::max(out.drift,std::abs(norm(sub(s.p[body],s.p[next]))/nominal-1));
      }
    }
    if(step%resolution==0 || out.gap<=0 || step==24*resolution)out.error=std::max(out.error,std::abs(energy(s)/initial_energy-1));
    out.orbits=double(step)/resolution;
    if(out.gap<=0) {out.contact=true;break;}
    if(step==24*resolution)break;
    leapfrog(s,dt*weight);leapfrog(s,dt*(1-2*weight));leapfrog(s,dt*weight);
  }
  return out;
}

void serialize(const Run& r,const Run& rough) {
  std::cout<<"{\"orbits\":"<<r.orbits<<",\"contact\":"<<(r.contact?"true":"false")
    <<",\"gap\":"<<r.gap<<",\"radial\":"<<r.radial<<",\"drift\":"<<r.drift<<",\"error\":"<<r.error
    <<",\"coarseOrbits\":"<<rough.orbits<<",\"coarseContact\":"<<(rough.contact?"true":"false")
    <<",\"coarseRadial\":"<<rough.radial<<",\"coarseDrift\":"<<rough.drift<<",\"duration\":"<<r.visual<<",\"frames\":[";
  for(size_t i=0;i<r.frames.size();i++) {
    if(i)std::cout<<',';
    std::cout<<'[';
    for(size_t j=0;j<r.frames[i].size();j++) {
      const Vec p=r.frames[i][j];
      if(j)std::cout<<',';
      std::cout<<p[0]<<','<<p[1]<<','<<p[2];
    }
    std::cout<<']';
  }
  std::cout<<"]}";
}

int main() {
  std::cout<<"'use strict';\nconst integratedOrbits = {\n"<<std::setprecision(10);
  bool first=true;
  for(const int count:{6,7,12})for(const std::string mode:{"flat","tilted","wide"}) {
    const Run rough=integrate(count,mode,96,false);
    const Run r=integrate(count,mode,192,true);
    std::cerr<<count<<" "<<mode<<" : "<<r.orbits<<" outer periods, "<<(r.contact?"contact":"clear")
      <<", gap "<<r.gap<<", radial "<<r.radial<<", neighbor "<<r.drift<<", energy "<<r.error<<"\n";
    if(!first)std::cout<<",\n";
    first=false;
    std::cout<<'"'<<count<<'-'<<mode<<"\":";
    serialize(r,rough);
  }
  const Run rough=integrate_nested(96,false),nested=integrate_nested(192,true);
  std::cerr<<"97 nested masses: "<<nested.orbits<<" inner periods, "<<(nested.contact?"contact":"clear")
    <<", gap "<<nested.gap<<", radial "<<nested.radial<<", neighbor "<<nested.drift<<", energy "<<nested.error<<"\n";
  std::cout<<",\n\"12-nested\":";
  serialize(nested,rough);
  std::cout<<"\n};\n";
}
