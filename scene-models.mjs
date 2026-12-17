const TAU = 2 * Math.PI;
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
const material = (rgb, alpha = 1, glass = false) => ({ rgb, alpha, glass });
const alloy = material([28, 47, 78]);
const bevel = material([61, 89, 131]);
const purple = material([47, 47, 89]);
const dark = material([16, 28, 53]);
const metal = material([81, 113, 145]);
const bristles = material([72, 63, 102]);
const glass = material([82, 135, 179], .17, true);
const edge = "#85d7ff";
const seam = "#8198cf";
const dim = "#6486b1";
const identity = point => point;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function steps(count, sample) {
  return Array.from({ length: count }, (_, i) => sample(i / count * TAU, i));
}
function along(count, sample) {
  return Array.from({ length: count + 1 }, (_, i) => sample(i / count));
}
function loop(points, segments = 6) {
  const at = index => points[(index + points.length) % points.length];
  return points.flatMap((point, i) => Array.from({ length: segments }, (_, step) => {
    const t = step / segments;
    return point.map((b, axis) => {
      const a = at(i - 1)[axis], c = at(i + 1)[axis], d = at(i + 2)[axis];
      return (2*b + (c-a)*t + (2*a-5*b+4*c-d)*t*t + (3*b-a-3*c+d)*t**3)/2;
    });
  }));
}
function circle(x, y, radius, count = 24) {
  return steps(count, a => [x+radius*Math.cos(a), y+radius*Math.sin(a)]);
}

const cyan = "#7eddff";
const blue = "#7eb4ef";
const lavender = "#b192eb";
const navy = "#0c1932";
const oval = (x,y,rx,ry,count=24) => steps(count, angle => [x+rx*Math.cos(angle),y+ry*Math.sin(angle)]);

export function gloveIllustration({plate,detail,charge = () => {}}) {
  const tilt = points => points.map(([x, y]) => [.96 * x + .28 * y, -.28 * x + .96 * y]);
  const mount = (points, z, ...style) => detail(tilt(points), z, ...style);
  const glow = (points,z,options) => charge(tilt(points),z,options);
  const shell = (points, back, front, ...style) => plate(tilt(points), back, front, ...style);
  const palm = [[-.65,.48],[-.69,.02],[-.80,-.23],[-.69,-.47],[-.33,-.57],[.15,-.65],
    [.51,-.54],[.67,-.29],[.63,.18],[.41,.62],[.26,.76],[-.43,.74]];
  shell(palm, -.12, .18, "url(#alloy)", cyan);
  shell([[-.48,.54],[.33,.53],[.50,.80],[.38,1.21],[-.39,1.24],[-.53,.98]], -.17, .23);
  shell([[-.34,.76],[.31,.75],[.26,1.09],[-.28,1.12]], .23, .28, "url(#glass)", lavender);
  for (let i=0;i<4;i++){
    const indicator = [[-.16+i*.11,.84],[-.17+i*.11,.96]];
    mount(indicator,.30,cyan,1.2);
    glow(indicator,.30,{start:.12+i*.09,width:2.5});
  }
  glow([[0,.94],[0,.76],[-.025,.58],[-.016,.39],[.04,.14],[.04,-.04]],.31,
    {start:.72,duration:.90,width:3.1});
  shell([[-.43,-.25],[-.13,-.47],[.37,-.29],[.44,.16],[.17,.43],[-.29,.36]], .17, .28, "url(#glass)", lavender);
  mount(oval(.04,-.04,.22,.19,36), .32, blue, 1, navy);
  mount(oval(.04,-.04,.105,.088,24), .33, cyan, 1.4, "#264364");
  glow(oval(.04,-.04,.22,.19,36),.32,{start:1.42,width:2.8,closed:true});
  glow(oval(.04,-.04,.105,.088,24),.33,{start:1.53,width:2.5,closed:true,fill:.50});
  mount([[-.26,.14],[-.35,.23],[-.29,.31],[-.07,.32]], .32, blue);
  mount([[.19,-.23],[.28,-.19],[.33,-.04]], .32, blue);

  const fingers = [
    [[.49,-.37],[.61,-.64],[.73,-.95],[.74,-1.21]],
    [[.20,-.49],[.25,-.86],[.32,-1.25],[.31,-1.58]],
    [[-.13,-.46],[-.14,-.87],[-.17,-1.30],[-.23,-1.65]],
    [[-.47,-.39],[-.53,-.76],[-.61,-1.09],[-.70,-1.39]],
    [[-.60,.25],[-.91,.11],[-1.13,-.10],[-1.29,-.36]]
  ];
  fingers.forEach((joints, finger) => {
    const [baseX,baseY] = joints[0];
    const start = 1.88+.056*finger;
    glow([[.04,-.04],[baseX*.58,baseY*.61],[baseX,baseY]],.275,
      {start,duration:.40,width:2.2});
    joints.slice(1).forEach(([x, y], i) => {
      const [a, b] = joints[i];
      const span = Math.hypot(x - a, y - b);
      const width = (finger === 0 ? .105 : .132) - i * .014;
      const dx = (x - a) / span, dy = (y - b) / span;
      const end = span - (i === 2 ? .004 : .042);
      const point = (along, normal) => [a + dx * along - dy * normal, b + dy * along + dx * normal];
      shell([point(-.045,-.065),point(span,-.057),point(span,.057),point(-.045,.065)],
        -.09, .01, "url(#alloy)", "#5b82a7");
      const piece = [[.026,-.68],[.065,-1],[end-.055,-.78],[end,-.33],
        [end,.33],[end-.055,.78],[.065,1],[.026,.68]].map(([u,v]) => point(u,v * width));
      shell(piece, -.03 - i * .025, .17 - i * .021, i === 2 ? "url(#glass)" : "url(#alloy)");
      const [sx, sy] = point(end - .082, 0);
      mount(oval(sx, sy, .030, .026, 10), .18 - i * .021, cyan, .8, i === 2 ? cyan : navy);
      glow([point(.07,0),point(end-.038,0)],.195-i*.021,
        {start:start+.32+.31*i,duration:.37,width:2.2});
      glow(oval(sx,sy,.030,.026,12),.185-i*.021,
        {start:start+.49+.31*i,width:i===2?2.6:2.1,closed:true,fill:i===2?.95:.44});
      if (i < 2) {
        const joint = [point(end*.50,-.061),point(end*.50,.061)];
        mount(joint,.19-i*.021,lavender);
        glow(joint,.195-i*.021,{start:start+.42+.31*i,width:2.0});
      }
    });
  });
}

export function caduceusIllustration({plate,detail,tube}) {
  for (const side of [-1, 1]) {
    const wing = points => points.map(([x, y]) => [x * side, y]);
    plate(wing([[.10,-.95],[.36,-1.07],[.72,-1.12],[1.20,-1.24],[1.70,-1.40],
      [1.58,-1.13],[1.37,-.99],[1.49,-1.02],[1.36,-.78],[1.15,-.67],
      [1.28,-.72],[1.13,-.49],[.94,-.43],[1.01,-.48],[.79,-.29],[.51,-.28],
      [.27,-.42],[.18,-.60]]), -.18, .04, "url(#alloy)", blue);
    for (const [x,y] of [[1.55,-1.18],[1.31,-.91],[1.08,-.66],[.84,-.45]]) {
      detail(wing([[.24,-.79],[.62,-.71],[x * .77,y + .05],[x,y]]), .05, lavender, 1);
    }
  }
  plate([[-.056,-1.34],[.056,-1.34],[.05,1.42],[0,1.60],[-.05,1.42]],
    -.08, .09, "url(#glass)", cyan);
  plate(oval(0,-1.45,.119,.116), -.04, .17, "url(#glass)", cyan);
  for (const side of [-1, 1]) {
    const body = along(42, t => {
      const angle = t * TAU * 1.5;
      return [side * (.48 - .38 * t) * Math.cos(angle), -.57 + t * 1.84,
        side * (.29 - .17 * t) * Math.sin(angle) + .04];
    });
    tube([[side*.24,-.64,.15],[side*.35,-.69,.11],[side*.46,-.67,.08],
      [side*.51,-.62,.05], ...body], 4.5, side > 0 ? cyan : lavender, false);
    plate([[side*.39,-.73],[side*.25,-.75],[side*.18,-.69],[side*.20,-.62],[side*.37,-.61],[side*.45,-.67]],
      .06, .18, "url(#glass)", side > 0 ? cyan : lavender);
    detail(oval(side*.26,-.69,.017,.016,8), .19, cyan, .6, cyan);
  }
}

export function illustrationModel(build) {
  const features = [];
  build({
    plate: (outline,back,front,fill="url(#alloy)",stroke=blue,holes=[]) =>
      features.push({kind:"plate",outline,back,front,fill,stroke,holes}),
    detail: (points,z,stroke=cyan,weight=1,fill="none") =>
      features.push({kind:"detail",points,z,stroke,weight,fill}),
    tube: (points,weight,stroke=blue,outlined=true) =>
      features.push({kind:"tube",points,weight,stroke,outlined})
  });
  return features;
}

export function projectIllustration(model, project, showBack = false) {
  const parts = [];
  function shape(rings,fill,stroke,weight,closed=true,bias=0) {
    const points = rings[0];
    const depth = points.reduce((sum,point)=>sum+point[2],0)/points.length;
    parts.push({depth:depth+bias,rings,fill,stroke,weight,closed});
  }
  const plane = (points,z) => points.map(([x,y])=>project([x,y,z]));
  const area = points => points.reduce((sum,[x,y],i)=>{
    const [nextX,nextY] = points[(i+1)%points.length];
    return sum+x*nextY-y*nextX;
  },0);
  for (const feature of model) {
    if (feature.kind==="plate") {
      const {outline,back,front,fill,stroke,holes}=feature;
      const reversed = showBack && area(plane(outline,front))*area(outline)<0;
      const near = reversed ? back : front, far = reversed ? front : back;
      const rings = [outline,...holes];
      const caps = rings.map(ring=>plane(ring,near));
      for (const [index,points] of caps.entries()) {
        const opposite = plane(rings[index],far);
        const normal = area(points);
        points.forEach((a,i)=>{
          const k = (i+1)%points.length;
          const b = points[k], c = opposite[i];
          const side = (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
          if (Math.sign(side*normal)===(index ? 1 : -1)){
            shape([[c,a,b,opposite[k]]],navy,stroke,.62);
          }
        });
      }
      shape(caps,fill,stroke,1.25);
    } else if (feature.kind==="detail") {
      const {points,z,fill,stroke,weight}=feature;
      const projected = plane(points,z);
      if (!showBack || area(plane([[0,0],[1,0],[0,1]],z))>0){
        shape([projected],fill,stroke,weight,fill!=="none",.25);
      }
    } else {
      const projected = feature.points.map(project);
      for (let i=1;i<projected.length;i++){
        const a=projected[i-1], b=projected[i];
        parts.push({depth:(a[2]+b[2])/2,rings:[[a,b]],fill:"none",stroke:feature.stroke,
          weight:feature.weight,closed:false,tube:true,outlined:feature.outlined});
      }
    }
  }
  return parts.sort((a,b)=>a.depth-b.depth);
}

const caduceusModel = illustrationModel(caduceusIllustration);

function paintHealthcare(ctx,projector,width,height,progress) {
  // Match the original SVG camera and its fitted 125 6 376 342 viewBox.
  const fit = Math.min(width/376,height/342);
  const turn = progress===1 ? 0 : TAU*smooth(0,1,progress);
  const project = projector(width,height,.19+turn,-.14,95*fit,
    width/2+7*fit,height/2+3*fit);
  ctx.lineCap = ctx.lineJoin = "round";
  for (const part of projectIllustration(caduceusModel,project,true)) {
    ctx.beginPath();
    for (const ring of part.rings){
      ctx.moveTo(ring[0][0],ring[0][1]);
      for (let i=1;i<ring.length;i++)ctx.lineTo(ring[i][0],ring[i][1]);
      if (part.closed)ctx.closePath();
    }
    if (part.fill!=="none") {
      if (part.fill.startsWith("url(")){
        const points = part.rings[0];
        const min = Math.min(...points.map(point=>point[1]));
        const max = Math.max(...points.map(point=>point[1]));
        const fill = ctx.createLinearGradient(0,min,0,max);
        const stops = part.fill==="url(#glass)"
          ? [[0,"#364c72"],[.28,"#232e53"],[.68,"#101c37"],[1,"#1b3654"]]
          : [[0,"#263e60"],[.48,"#25304e"],[1,navy]];
        for (const [offset,color] of stops)fill.addColorStop(offset,color);
        ctx.fillStyle=fill;
      } else {
        ctx.fillStyle=part.fill;
      }
      ctx.fill(part.rings.length>1?"evenodd":"nonzero");
    }
    if (part.outlined){
      ctx.strokeStyle=navy;
      ctx.lineWidth=(part.weight+2.3)*fit;
      ctx.stroke();
    }
    ctx.strokeStyle=part.stroke;
    ctx.lineWidth=part.weight*fit;
    ctx.stroke();
  }
}

function mountGlove(svg,projector) {
  const ns = "http://www.w3.org/2000/svg";
  const project = projector(640,360,.43,-.23,97);
  const group = document.createElementNS(ns,"g");
  group.setAttribute("pointer-events","none");
  group.setAttribute("visibility","hidden");
  svg.append(group);
  const cues = [];
  gloveIllustration({
    plate:()=>{}, detail:()=>{},
    charge(points,z,{start,duration,width,closed=false,fill=0}){
      const d = points.map(([x,y],i)=>{
        const [u,v] = project([x,y,z]);
        return (i?"L":"M")+u.toFixed(2)+" "+v.toFixed(2);
      }).join("")+(closed?"Z":"");
      const mark = document.createElementNS(ns,"g");
      const paths = [];
      mark.setAttribute("opacity","0");
      for (const [color,weight,opacity] of [[lavender,width+3,.22],[cyan,width+1,.48],["#bcf4ff",width,.92]]){
        const path = document.createElementNS(ns,"path");
        for (const [key,val] of Object.entries({d,stroke:color,"stroke-width":weight,"stroke-opacity":opacity,
          "stroke-linecap":"round","stroke-linejoin":"round",fill:fill?cyan:"none","fill-opacity":fill/3})){
          path.setAttribute(key,val);
        }
        if (duration){
          path.setAttribute("pathLength","1");
          path.setAttribute("stroke-dasharray",".22 1");
          path.setAttribute("stroke-dashoffset",".22");
        }
        mark.append(path);
        paths.push(path);
      }
      group.append(mark);
      cues.push({mark,paths,start,duration});
    }
  });
  let active = false, lastUpdate = -Infinity;
  return {
    reset(){
      if (!active) return;
      active = false;
      group.setAttribute("visibility","hidden");
      svg.style.removeProperty("translate");
      svg.style.removeProperty("rotate");
    },
    draw(age){
      const float = Math.sin(age*TAU/7.4);
      svg.style.translate = "0 "+(-5*float).toFixed(2)+"px";
      svg.style.rotate = "y "+(5*float).toFixed(2)+"deg";
      if (active && age-lastUpdate < .032) return;
      if (!active) group.setAttribute("visibility","visible");
      active = true;
      lastUpdate = age;
      const phase = age%5.4;
      const release = 1-smooth(4.08,5.06,phase);
      for (const cue of cues) {
        const elapsed = phase-cue.start;
        const t = cue.duration ? clamp(elapsed/cue.duration,0,1) : 0;
        const opacity = cue.duration
          ? smooth(0,.13,t)*(1-smooth(.80,1,t))
          : smooth(0,.36,elapsed)*release;
        const value = opacity.toFixed(2);
        if (cue.value!==value){
          cue.mark.setAttribute("opacity",value);
          cue.value=value;
        }
        if (cue.duration && opacity>.004){
          const offset = (.22-1.22*t).toFixed(3);
          if (cue.offset!==offset){
            for (const path of cue.paths)path.setAttribute("stroke-dashoffset",offset);
            cue.offset=offset;
          }
        }
      }
    }
  };
}

function mesh(faces = [], lines = [], pose = null) {
  function face(rings, finish) { faces.push({ rings, finish, pose }); }
  function line(points, color = edge, weight = 1, alpha = .68) {
    lines.push({ points, color, weight, alpha, pose });
  }
  function connect(back, front, finish, invert = false) {
    for (let i = 0; i < back.length; i++) {
      const j = (i + 1) % back.length;
      const quad = [front[i],back[i],back[j],front[j]];
      face([invert ? quad.reverse() : quad], finish);
    }
  }
  // The front and back each have an even-odd aperture. The opening also
  // has its own walls, so it stays open when the object is tilted.
  function plate(outline, holes, depth, finish, place, lip = .045) {
    const rings = [outline,...holes];
    const front = [], back = [];
    rings.forEach((ring,i) => {
      const direction = i ? 1 : -1;
      const center = ring[0].map((_,axis)=>ring.reduce((sum,p)=>sum+p[axis],0)/ring.length);
      const inset = ring.map(point=>point.map((v,axis)=>center[axis]+(v-center[axis])*(1+lip*direction)));
      const levels = [
        inset.map(([x,y])=>place(x,y,-depth/2)),ring.map(([x,y])=>place(x,y,-depth*.28)),
        ring.map(([x,y])=>place(x,y,depth*.28)),inset.map(([x,y])=>place(x,y,depth/2))
      ];
      back.push(levels[0]); front.push(levels[3]);
      connect(levels[0],levels[1],bevel,Boolean(i));
      connect(levels[1],levels[2],alloy,Boolean(i));
      connect(levels[2],levels[3],bevel,Boolean(i));
      line([...levels[3],levels[3][0]],i?seam:edge,i?.8:1.1);
      line([...levels[0],levels[0][0]],dim,.7,.4);
    });
    face(front,finish);
    face(back.map(ring=>ring.slice().reverse()),dark);
  }
  function sweep(rings, finish, reverse = false) {
    for (let i=1;i<rings.length;i++) connect(rings[i-1],rings[i],finish,reverse);
  }
  return {faces,lines,face,line,plate,sweep};
}

function spatialPainting(small) {
  const faces = [], lines = [];
  const controls = [[-1.83,.53,-.51],[-1.46,-.28,-.80],[-.58,-.86,-.67],
    [.45,-.70,-.11],[1.10,-.09,.55],[.76,.60,.67],[-.16,.72,.29],
    [-.72,.32,-.20],[-.35,-.12,-.62],[.47,-.16,-.74],[1.15,-.46,-.49],
    [1.46,-.64,-.25],[1.62,-.68,.03]];
  const subdivisions = small ? 6 : 9;
  const path = loop([controls[0], ...controls, controls.at(-1)], subdivisions)
    .slice(subdivisions, controls.length * subdivisions).concat([controls.at(-1)]);
  const unit = ([x,y,z]) => {
    const length = Math.hypot(x,y,z) || 1;
    return [x/length,y/length,z/length];
  };
  const cross = ([a,b,c], [x,y,z]) => [b*z-c*y,c*x-a*z,a*y-b*x];
  const between = (a,b,t) => a.map((x,i) => x+(b[i]-x)*t);
  const widths = [-1,-.72,-.23,.23,.72,1];
  const samples = path.map((center, i) => {
    const prev = path[Math.max(0,i-1)], next = path[Math.min(path.length-1,i+1)];
    const tangent = unit(next.map((coordinate, axis) => coordinate - prev[axis]));
    const normal = unit([-tangent[1],tangent[0],0]);
    const binormal = cross(tangent, normal);
    const t = i/(path.length-1);
    const twist = .62*Math.sin(t*TAU*1.45)+.28*Math.cos(t*TAU*2.2);
    const transverse = normal.map((coordinate,axis) =>
      coordinate*Math.cos(twist)+binormal[axis]*Math.sin(twist));
    const breadth = (.19+.15*Math.sin(t*Math.PI)**2+.064*Math.sin(t*TAU*2.3))
      * (.35+.65*smooth(0,.115,t));
    return {center,tangent,normal,binormal,edges:widths.map(w =>
      center.map((coordinate,axis) => coordinate+transverse[axis]*breadth*w
        +binormal[axis]*.054*w*w))};
  });
  const count = samples.length-1;
  const at = progress => {
    const step = progress*count;
    const index = Math.min(count-1,Math.floor(step));
    const t = step-index;
    const a = samples[index], b = samples[index+1];
    const tangent = unit(between(a.tangent,b.tangent,t));
    const normal = unit([-tangent[1],tangent[0],0]);
    return {
      center: between(a.center,b.center,t),
      tangent, normal, binormal: cross(tangent,normal),
      edges: a.edges.map((point,i) => between(point,b.edges[i],t))
    };
  };

  const brush = mesh(faces, lines, ({progress}) => {
    const {center,tangent,normal,binormal} = at(progress);
    return {point: ([x,y,z]) => center.map((coordinate,axis) =>
      coordinate+tangent[axis]*x+normal[axis]*y+binormal[axis]*z)};
  });
  const segments = small ? 10 : 16;
  const sweep = (profile, finish) => {
    const rings = profile.map(([x,r,depth = r,curve = 0]) =>
      steps(segments,a => [x,curve+r*Math.cos(a),depth*Math.sin(a)]));
    brush.sweep(rings, finish, true);
    brush.face([rings[0].slice().reverse()], finish);
    brush.face([rings.at(-1)], finish);
  };
  sweep([[.52,.082],[.71,.074],[1.01,.062],[1.15,.043],[1.25,.025],[1.29,.007]],purple);
  sweep([[.31,.081,.061],[.36,.098,.067],[.49,.093,.075],[.57,.086,.078],[.62,.081]],metal);
  sweep([[0,.004,.004],[.077,.039,.023,.011],[.19,.073,.039,.013],[.33,.091,.059]],bristles);
  for (const x of [.36,.54,.59]){
    brush.line(along(segments,t=>[x,.095*Math.cos(t*TAU),.079*Math.sin(t*TAU)]),seam,.62,.64);
  }
  for (let strand=-3; strand<=3; strand++){
    brush.line(along(9,t=>[.027+.31*t,strand*.022*t+.018*t*(1-t),.044*t*Math.sqrt(1-(strand/4)**2)]),
      "#b8b3d1",.58,.56);
  }
  const swatches = [[97,206,246],[154,125,240],[200,123,190],[115,177,252]];
  const colors = path.slice(1).map((_,index) => {
    const sweep = index/(count-1)*(swatches.length-1);
    const first = Math.min(swatches.length-2, Math.floor(sweep));
    return between(swatches[first],swatches[first+1],sweep-first);
  });
  let paintedProgress, paintedTrail;
  function ribbon({progress}) {
    if (paintedProgress===progress) return paintedTrail;
    const trail = mesh();
    const last = Math.ceil(progress*count);
    const taper = (sample, t) => sample.edges.map(point =>
      between(sample.center,point,smooth(0,.075,progress-t)));
    let left = taper(samples[0],0);
    for (let i=0; i<last; i++){
      const a = samples[i];
      const terminal = i===last-1;
      const b = terminal ? at(progress) : samples[i+1];
      const right = taper(b,terminal ? progress : (i+1)/count);
      const color = colors[i];
      const opacity = .58+.42*smooth(0,.12,i/count);
      const translucency = [.13,.34,.59,.33,.13];
      for (let band=0;band<widths.length-1;band++){
        const rgb = band===2 ? color.map(channel => .77*channel+48) : color;
        trail.face([[left[band],left[band+1],right[band+1],right[band]]],{
          ...material(rgb,translucency[band]*opacity), luminous:true
        });
      }
      const highlight = color.map(channel=>Math.round(.66*channel+80));
      trail.line([left[1],right[1]],highlight,.73,.66*opacity);
      trail.line([a.center,b.center],highlight,1.24,.70*opacity);
      trail.line([left[4],right[4]],highlight,.59,.36*opacity);
      left = right;
    }
    paintedProgress = progress;
    paintedTrail = trail;
    return trail;
  }
  return {faces,lines,ribbon};
}

// Give each power-on pulse a different rise, fall, and peak.
const ignitionCurve = [
  [0,0],[.10,0],[.30,.72],[.49,.14],[.70,.92],
  [.88,.25],[1.10,1],[1.25,.66],[1.50,1]
];
const ignitionDuration = ignitionCurve.at(-1)[0];

function ignitionBrightness(elapsed) {
  for (let i=1; i<ignitionCurve.length; i++) {
    const [end, brightness] = ignitionCurve[i];
    if (elapsed <= end) {
      const [start, previous] = ignitionCurve[i-1];
      return previous + (brightness-previous)*smooth(start,end,elapsed);
    }
  }
  return 1;
}

function engineering(small) {
  const faces=[], lines=[];
  const m=mesh(faces,lines);
  const fx=-.64, fy=-.31;
  const point=(x,y,z)=>[x+fx,y+fy,z-.1];
  const ringCount=small ? 16 : 21;
  function turn(profile,finish,surface=m) {
    const rings = profile.map(([y,r])=>steps(ringCount,a=>point(r*Math.cos(a),y,r*Math.sin(a))));
    surface.sweep(rings,finish,true);
  }
  const profile = [[-1.25,0],[-1.22,.20],[-1.14,.40],[-.98,.59],[-.70,.68],[-.41,.64],
    [-.15,.51],[.07,.35],[.30,.245],[.55,.225]];
  // Interpolate the lathe profile without wrapping the neck through the crown.
  const neighbors = [profile[0], ...profile, profile.at(-1)];
  const subdivisions = 2;
  const envelope = loop(neighbors, subdivisions).slice(subdivisions, profile.length * subdivisions);
  envelope.push(profile.at(-1));
  const globe = mesh(faces,lines,({ignition}) => ({warmth: ignition * .42}));
  turn(envelope.map(([y,r])=>[y,Math.max(.007,r)]),glass,globe);
  for (const angle of [.36,1.37,2.64]) {
    m.line(envelope.map(([y,r])=>point(r*Math.cos(angle),y,r*Math.sin(angle))),
      angle===1.37 ? "#a0cbf0" : dim,angle===1.37?1.2:.72,angle===1.37?.65:.42);
  }
  m.line(steps(ringCount+1,(_,i)=>{
    const a=i/ringCount*TAU;
    return point(.228*Math.cos(a),.545,.228*Math.sin(a));
  }),edge,1,.75);
  turn([[.51,.217],[.53,.239],[.58,.244],[.87,.234],[.98,.205],[1.045,.154],[1.08,.05]],metal);
  const threads=along(92,t=>{
    const a=t*TAU*4.35;
    const radius=.245-.02*t;
    return point(radius*Math.cos(a),.557+.43*t,radius*Math.sin(a));
  });
  m.line(threads,"#273b60",3,.89);
  m.line(threads.map(([x,y,z])=>[x,y-.014,z+.005]),"#a7c8e2",1.1,.87);
  m.line([point(-.08,.56,.055),point(-.18,.04,.08),point(-.25,-.24,.095)],seam,1.5,.88);
  m.line([point(.08,.56,.055),point(.18,.04,.08),point(.25,-.24,.095)],seam,1.5,.88);
  const coil=along(60,t=>point(-.25+.5*t,-.24+.039*Math.sin(t*TAU*8),.095+.034*Math.cos(t*TAU*8)));
  m.line(coil,"#7b839a",1.35,.70);
  const lit = mesh(faces,lines,({ignition}) => ({opacity: ignition}));
  // Let the same filament light bleed softly beyond the glass.
  for (const [radius,alpha] of [[.64,.006],[.57,.008],[.51,.01],[.45,.014],[.39,.019],
    [.33,.022],[.27,.027],[.22,.035],[.17,.037],[.12,.045]]){
    const halo = steps(24,a=>point(radius*Math.cos(a),-.25+radius*.79*Math.sin(a),.18));
    lit.face([halo],{...material([250,153,82],alpha),luminous:true});
  }
  lit.line(coil,"#ffc77c",4.6,.24);
  lit.line(coil,"#fff0ca",1.76,.98);

  const pressure=Math.PI/9;
  const involute=angle=>Math.tan(angle)-angle;
  function gear(x,y,teeth,pitch,phase,rate) {
    const base=pitch*Math.cos(pressure);
    const angleAt=r=>involute(Math.acos(Math.min(1,base/r)));
    const half=Math.PI/(teeth*2)-.011;
    const root=pitch-.064, tip=pitch+.052;
    const pitchStep=TAU/teeth;
    const flank=r=>half+involute(pressure)-angleAt(r);
    const polar=(angle,r)=>[r*Math.cos(angle),r*Math.sin(angle)];
    const outside=Array.from({length:teeth},(_,i)=>{
      const a=i*pitchStep;
      const radii = along(2, t => root + (tip-root)*t);
      return [polar(a-pitchStep*.5,root), ...radii.map(r=>polar(a-flank(r),r)),
        ...radii.slice().reverse().map(r=>polar(a+flank(r),r))];
    }).flat();
    const bores=[circle(0,0,pitch*.23,22),...steps(5,a=>
      circle(pitch*.48*Math.cos(a),pitch*.48*Math.sin(a),pitch*.115,small ? 9 : 11))];
    const g=mesh(faces,lines,({time,ignition})=>{
      const a=phase+time*rate, c=Math.cos(a), s=Math.sin(a);
      return {
        warmth: ignition * (teeth===16 ? .58 : .23),
        point: ([u,v,w]) => {
          const localX=u*c-v*s, localY=u*s+v*c;
          return [x+localX,y+.90*localY-.436*w,.22+.436*localY+.90*w];
        }
      };
    });
    g.plate(outside,bores,.26,material([43,62,92]),(a,b,c)=>[a,b,c],.017);
    g.line(steps(33,(_,i)=>{
      const a=i/32*TAU;
      return [pitch*.33*Math.cos(a),pitch*.33*Math.sin(a),.134];
    }),seam,.8,.72);
  }
  const speed = TAU/19;
  gear(.38,.61,16,.70,0,speed);
  gear(1.605,.61,12,.525,Math.PI-Math.PI/12,-speed*16/12);
  return {faces,lines};
}

function researchDiagrams() {
  const faces = [], lines = [];
  function layer([x,y,z], angle, delay) {
    const c = Math.cos(angle), s = Math.sin(angle);
    return mesh(faces,lines,({progress}) => {
      const assembly = smooth(delay,delay+.56,progress);
      const spread = 1-assembly;
      return {
        opacity: .14+.86*assembly,
        point: ([u,v,w]) => [x* (1+.26*spread)+u*c+w*s,
          y+v+.35*spread,z-u*s+w*c-.43*spread]
      };
    });
  }
  function plane(m, x0, y0, x1, y1, color) {
    const corners = [[x0,y0,0],[x1,y0,0],[x1,y1,0],[x0,y1,0]];
    m.face([corners],{...material(color,.13),luminous:true});
    m.line([...corners,corners[0]],dim,.72,.37);
  }
  const chart = layer([-.53,.29,.42],-.18,.11);
  plane(chart,-1.04,-.62,.76,.55,[76,146,181]);
  chart.line([[-.86,-.36,.04],[-.86,.35,.04],[.57,.35,.04]],dim,.75,.72);
  for (const y of [-.20,-.03,.14]){
    chart.line([[-.85,y,.03],[.56,y,.03]],dim,.63,.29);
  }
  chart.line([[-.85,.21,.045],[-.58,.13,.045],[-.39,.18,.045],[-.14,-.07,.045],
    [.08,-.02,.045],[.32,-.27,.045],[.55,-.23,.045]],edge,1.7,.78);
  chart.line([[-.85,.25,.04],[-.51,.22,.04],[-.31,.04,.04],[.03,.14,.04],
    [.28,.01,.04],[.53,.05,.04]],"#c7a1f0",1.13,.60);

  const topology = layer([.72,-.40,-.11],.42,.30);
  plane(topology,-.69,-.65,.87,.64,[119,113,179]);
  const nodes = [[-.51,.13],[-.28,-.26],[.12,-.38],[.56,-.11],[.60,.31],[.06,.41],[-.14,.03]];
  for (const [a,b] of [[0,1],[0,5],[0,6],[1,2],[1,6],[2,3],[2,6],[3,4],[3,6],[4,5],[5,6]]){
    topology.line([nodes[a],nodes[b]].map(([x,y])=>[x,y,.055]),seam,1,.58);
  }
  for (const [x,y] of nodes){
    topology.face([circle(x,y,.048,12).map(([u,v])=>[u,v,.062])],
      {...material([158,204,236],.74),luminous:true});
  }

  const series = layer([.83,.52,-.32],-.39,0);
  plane(series,-.32,-.33,1.04,.53,[77,113,175]);
  for (const [i,height] of [.32,.40,.23,.53,.37].entries()){
    const x=-.16+i*.205, y=.35-height;
    series.face([[[x,y,.035],[x+.103,y,.035],[x+.103,.35,.035],[x,.35,.035]]],
      {...material([131,155,206],.21+i*.047),luminous:true});
  }
  return {faces,lines};
}

export const modelSpecs = {
  art: {create:spatialPainting, span:5.42, rise:3.86, yaw:.26, pitch:-.23, center:.47},
  engineering: {create:engineering, span:3.91, rise:3.28, yaw:.36, pitch:-.22, center:.472, viewHeight:488},
  poster: {create:researchDiagrams, span:4.04, rise:2.47, yaw:.26, pitch:-.31, viewHeight:350}
};

export function paintModel(ctx, model, spec, projection, width, height, view = {}) {
  const pose = {time:0, turn:0, tilt:0, lift:0, progress:1, ignition:1, ...view};
  const scale = Math.min(width/spec.span,height/spec.rise);
  const project = projection(width,height,spec.yaw+pose.turn,spec.pitch+pose.tilt,scale,
    width*(spec.center ?? .5),height*.50+pose.lift);
  const transforms = new Map();
  function transform(id) {
    if (!transforms.has(id)){
      const {point=identity, opacity=1, warmth=0} = id ? id(pose) : {};
      const vertices = new Map();
      transforms.set(id,{
        opacity, warmth,
        project(vertex) {
          let projected = vertices.get(vertex);
          if (!projected) {
            projected = project(point(vertex));
            vertices.set(vertex,projected);
          }
          return projected;
        }
      });
    }
    return transforms.get(id);
  }
  const trail = model.ribbon?.(pose);
  const faces = trail ? model.faces.concat(trail.faces) : model.faces;
  const lines = trail ? model.lines.concat(trail.lines) : model.lines;
  const queue = [];
  for (const face of faces) {
    const group = transform(face.pose);
    if (group.opacity < .003) continue;
    const poly = face.rings[0].map(group.project);
    let signedArea = 0, depth = 0;
    for (let i=0; i<poly.length; i++){
      const a = poly[i], b = poly[(i+1)%poly.length];
      signedArea += a[0]*b[1]-a[1]*b[0];
      depth += a[2];
    }
    const {rgb, glass, luminous, alpha:opacity} = face.finish;
    if (signedArea < 0 && !luminous) continue;
    const rings = [poly];
    for (let i=1;i<face.rings.length;i++) rings.push(face.rings[i].map(group.project));

    let shading = 1, specular = 0, alpha = opacity * group.opacity;
    if (!luminous) {
      const [a,b,c] = poly;
      const ux=(b[0]-a[0])/scale, uy=(b[1]-a[1])/scale, uz=b[2]-a[2];
      const vx=(c[0]-a[0])/scale, vy=(c[1]-a[1])/scale, vz=c[2]-a[2];
      const nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
      const length = Math.hypot(nx,ny,nz)||1;
      const diffuse = Math.max(0,(-.38*nx-.55*ny+.73*Math.abs(nz))/length);
      // The quantized diffuse lighting lets adjacent opaque facets share a single fill.
      shading = Math.round((.62+.46*diffuse)*39)/39;
      specular = Math.round(Math.max(0,nz/length)*5)*2;
      if (glass) alpha *= .76+.55*(1-Math.abs(nz)/length);
    }
    const {warmth} = group;
    const red = Math.min(255,Math.round(rgb[0]*shading+specular+37*warmth));
    const green = Math.min(255,Math.round(rgb[1]*shading+specular+17*warmth));
    const blue = Math.min(255,Math.round(rgb[2]*shading+specular+1*warmth));
    queue.push({rings,depth:depth/poly.length,fill:"rgb("+red+" "+green+" "+blue+")",alpha});
  }
  for (const line of lines) {
    const group = transform(line.pose);
    const alpha = line.alpha*group.opacity;
    if (alpha < .003) continue;
    const vertices = line.points.map(group.project);
    // Short segments can pass behind the bulb's screw base and between ribbon layers.
    for (let start=0;start<vertices.length-1;start+=5){
      const part = vertices.slice(start,start+6);
      let depth = 0;
      for (const point of part) depth += point[2];
      queue.push({rings:[part],depth:.014+depth/part.length,stroke:line.color,weight:line.weight,alpha});
    }
  }
  queue.sort((a,b)=>a.depth-b.depth);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  function trace(item) {
    for (const ring of item.rings){
      ctx.moveTo(ring[0][0],ring[0][1]);
      for (let j=1;j<ring.length;j++) ctx.lineTo(ring[j][0],ring[j][1]);
      if (item.fill) ctx.closePath();
    }
  }
  for (let i=0;i<queue.length;i++){
    const item = queue[i];
    ctx.beginPath();
    trace(item);
    ctx.globalAlpha = item.alpha;
    if (item.fill) {
      ctx.fillStyle = item.fill;
      if (item.alpha===1 && item.rings.length===1) {
        while (queue[i+1]?.alpha===1 && queue[i+1].rings.length===1 && queue[i+1].fill===item.fill){
          trace(queue[++i]);
        }
      }
      ctx.fill(item.rings.length>1 ? "evenodd" : "nonzero");
    } else {
      ctx.lineWidth = item.weight;
      ctx.strokeStyle = item.stroke;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

export function mountModels(projector, motionEnabled) {
  const coarse = matchMedia("(pointer: coarse)");
  const states = new Map();
  const faq = document.querySelector("#faq");
  const header = document.querySelector(".site-header");
  let frame, previous, engineering, scrollPending = true;
  const allowed = () => motionEnabled() && !document.hidden;
  function sync() {
    const animate = allowed();
    if (!animate) faq.classList.remove("faq-arriving");
    for (const state of states.values()){
      if (!animate || !state.visible) {
        state.glove?.reset();
        if (state.rendered) {
          state.element.classList.remove("is-rendered");
          state.rendered = false;
        }
      }
    }
    if (animate && [...states.values()].some(state=>state.visible && state.width)){
      if (frame===undefined) frame = requestAnimationFrame(draw);
    } else {
      if (frame!==undefined) cancelAnimationFrame(frame);
      frame = previous = undefined;
    }
  }
  function readScroll(state) {
    const bounds = state.element.getBoundingClientRect();
    state.scroll = clamp((bounds.top+bounds.height/2-innerHeight/2)/innerHeight,-.65,.65);
    if (state.name==="art") {
      const chapter = state.chapter.getBoundingClientRect();
      const start = Math.min(innerHeight*.40, innerHeight-chapter.height+60);
      state.progress = clamp((start-chapter.top)/Math.max(131,chapter.height*.64),0,1);
    } else if (state.name==="health") {
      const chapter = state.chapter.getBoundingClientRect();
      state.progress = clamp((innerHeight*.76-chapter.top)/(innerHeight*.62),0,1);
    } else if (state.name==="poster") {
      const section = state.chapter.getBoundingClientRect();
      state.progress = clamp((innerHeight*.91-section.top)/(innerHeight*.66),0,1);
    } else if (state.name==="engineering") {
      // Wait until the bulb can be seen, rather than using up the pulses
      // while only the edge of the artwork has reached the viewport.
      const filament = bounds.top + bounds.height*.35;
      state.bulbVisible = filament >= header.getBoundingClientRect().bottom && filament <= innerHeight;
    }
  }
  function draw(now) {
    frame = undefined;
    const elapsed = previous===undefined ? 0 : (now-previous)/1000;
    const dt = Math.min(.05,elapsed);
    previous = now;
    for (const state of states.values()){
      if (!state.visible || !state.width) continue;
      if (scrollPending) readScroll(state);
      state.age += dt;
      if (state.glove){
        state.glove.draw(state.age);
        continue;
      }
      if (state.name==="engineering" && (state.bulbVisible || state.ignitionAge > 0)) {
        state.ignitionAge = Math.min(ignitionDuration,state.ignitionAge+elapsed);
      }
      const ease = 1-Math.exp(-dt*5);
      state.x += (state.targetX-state.x)*ease;
      state.y += (state.targetY-state.y)*ease;
      const {age,ctx,width,height,progress} = state;
      if (state.name==="health"){
        // Reproject only when the scroll pose changes. Floating is a
        // compositor transform of the finished frame.
        if (state.paintedProgress!==progress){
          ctx.clearRect(0,0,width,height);
          paintHealthcare(ctx,projector,width,height,progress);
          state.paintedProgress = progress;
        }
        state.canvas.style.translate = "0 "+(Math.sin(age*.78)*4).toFixed(2)+"px";
      } else {
        ctx.clearRect(0,0,width,height);
        const ignition = state.name==="engineering" ? ignitionBrightness(state.ignitionAge) : 0;
        paintModel(ctx,state.model,state.spec,projector,width,height,{
          time:age, progress, ignition,
          turn:state.x*.32+state.scroll*.15+Math.sin(age*.55)*.043,
          tilt:state.y*.19+Math.cos(age*.45)*.028,
          lift:Math.sin(age*.76)*Math.min(7,height*.019)
        });
      }
      if (!state.rendered) {
        state.element.classList.add("is-rendered");
        state.rendered = true;
      }
    }
    scrollPending = false;
    frame = requestAnimationFrame(draw);
  }
  const intersection = new IntersectionObserver(entries=>{
    for (const entry of entries){
      if (entry.target===faq){
        if (allowed() && entry.intersectionRatio>=.13){
          faq.classList.add("faq-arriving");
          intersection.unobserve(faq);
        }
        continue;
      }
      if (entry.target===engineering?.chapter){
        if (!entry.isIntersecting) engineering.ignitionAge = 0;
        continue;
      }
      states.get(entry.target).visible = entry.intersectionRatio >= .015;
    }
    scrollPending = true;
    sync();
  },{rootMargin:`-${header.offsetHeight}px 0px 0px`,threshold:[0,.015,.13]});
  intersection.observe(faq);
  const resize = new ResizeObserver(entries=>{
    for (const {target,contentRect} of entries){
      const state = states.get(target);
      const {width,height} = contentRect;
      if (!width || !height) continue;
      const small = width < 395;
      if (state.spec && state.small!==small) state.model = state.spec.create(small);
      state.small = small;
      state.width = width;
      state.height = height;
      if (!state.canvas) continue;
      const ratio = Math.min(devicePixelRatio,state.name==="engineering" ? 1 : small ? 1.1 : 1.35);
      state.canvas.width = Math.round(width*ratio);
      state.canvas.height = Math.round(height*ratio);
      state.paintedProgress = undefined;
      state.ctx.setTransform(ratio,0,0,ratio,0,0);
    }
    scrollPending = true;
    sync();
  });
  for (const element of document.querySelectorAll("[data-model]")){
    const name = element.dataset.model;
    const canvas = element.querySelector("canvas");
    const ctx = canvas?.getContext("2d");
    if (name!=="xr" && !ctx) continue;
    const glove = name==="xr" ? mountGlove(element.querySelector("svg"),projector) : null;
    const spec = modelSpecs[name];
    const chapter = element.closest(name==="poster" ? "section" : ".focus-chapter");
    const state = {element,canvas,ctx,glove,name,spec,chapter,visible:false,rendered:false,
      x:0,y:0,targetX:0,targetY:0,scroll:0,progress:0,age:0,ignitionAge:0};
    states.set(element,state);
    intersection.observe(element);
    resize.observe(element);
    if (name==="engineering"){
      engineering = state;
      intersection.observe(chapter);
    }
    if (!spec) continue;
    element.addEventListener("pointermove",event=>{
      if (coarse.matches || event.pointerType!=="mouse" || !allowed()) return;
      const bounds = element.getBoundingClientRect();
      state.targetX = clamp((event.clientX-bounds.left)/bounds.width-.5,-.5,.5);
      state.targetY = clamp((event.clientY-bounds.top)/bounds.height-.5,-.5,.5);
    },{passive:true});
    element.addEventListener("pointerleave",()=> {state.targetX=state.targetY=0;});
  }
  window.addEventListener("scroll",()=> {scrollPending=true;},{passive:true});
  document.addEventListener("visibilitychange",sync);
  document.addEventListener("siits:playback",sync);
}
