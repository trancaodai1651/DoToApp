const vertexSource='#version 300 es\nin vec3 point; uniform mat4 camera; out vec3 position; void main(){position=point;gl_PointSize=2.2;gl_Position=camera*vec4(point,1.0);}'
const fragmentSource=`#version 300 es
precision highp float;
in vec3 position;
uniform vec3 color;
uniform int shaded;
out vec4 pixel;
void main(){
  float light=1.0;
  if(shaded==1){
    vec3 n=normalize(cross(dFdx(position),dFdy(position)));
    light=0.64+0.36*abs(dot(n,normalize(vec3(0.35,0.4,0.85))));
  }
  pixel=vec4(color*light,1.0);
}`

function compile(gl,type,source){
  const shader=gl.createShader(type)
  gl.shaderSource(shader,source)
  gl.compileShader(shader)
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error('PREVIEW_WEBGL')
  return shader
}

const bounds=(...arrays)=>{
  const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity]
  for(const vertices of arrays){
    if(!vertices)continue
    for(let i=0;i<vertices.length;i+=3){
      for(let axis=0;axis<3;axis++){
        low[axis]=Math.min(low[axis],vertices[i+axis])
        high[axis]=Math.max(high[axis],vertices[i+axis])
      }
    }
  }
  return {low,high}
}

export function createViewport(canvas){
  const gl=canvas.getContext('webgl2',{antialias:true,alpha:false})
  if(!gl)throw Error('PREVIEW_WEBGL')
  const program=gl.createProgram()
  for(const [type,source] of [[gl.VERTEX_SHADER,vertexSource],[gl.FRAGMENT_SHADER,fragmentSource]]){
    const shader=compile(gl,type,source)
    gl.attachShader(program,shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('PREVIEW_WEBGL')
  gl.useProgram(program)
  const point=gl.getAttribLocation(program,'point')
  const camera=gl.getUniformLocation(program,'camera')
  const color=gl.getUniformLocation(program,'color')
  const shaded=gl.getUniformLocation(program,'shaded')
  gl.enableVertexAttribArray(point)
  gl.enable(gl.DEPTH_TEST)
  gl.depthFunc(gl.LEQUAL)
  const plate=gl.createBuffer(),grid=gl.createBuffer(),edge=gl.createBuffer(),mesh=gl.createBuffer(),sample=gl.createBuffer(),path=gl.createBuffer()
  let bed=[0,0,250,250],model=null,toolpath=null,modelBounds=null,pathBounds=null
  let yaw=Math.PI/4,pitch=0.76,zoom=1,pan=[0,0],mode='prepare',layer=0,drag=null,frame=0
  let gridCount=0

  function upload(buffer,vertices){
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
    gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW)
  }
  function updateBed(){
    const [x,y,u,v]=bed,z=-0.15
    upload(plate,new Float32Array([x,y,z,u,y,z,u,v,z,x,y,z,u,v,z,x,v,z]))
    upload(edge,new Float32Array([x,y,0,u,y,0,u,v,0,x,v,0]))
    const lines=[]
    const cell=Math.max(10,Math.ceil(Math.max(u-x,v-y)/500)*10)
    for(let a=x+cell;a<u;a+=cell)lines.push(a,y,-0.06,a,v,-0.06)
    for(let b=y+cell;b<v;b+=cell)lines.push(x,b,-0.06,u,b,-0.06)
    gridCount=lines.length/3
    upload(grid,new Float32Array(lines))
  }
  function updateModel(){
    modelBounds=model?bounds(model.vertices,model.points):null
    if(!model)return
    let data=model.vertices
    if(model.centerOnBed){
      const {low,high}=modelBounds
      const offset=[(bed[0]+bed[2]-low[0]-high[0])/2,(bed[1]+bed[3]-low[1]-high[1])/2,-low[2]]
      data=model.vertices.map((n,i)=>n+offset[i%3])
      modelBounds=bounds(data)
    }
    upload(mesh,data)
    if(model.points?.length)upload(sample,model.points)
  }
  function drawBuffer(buffer,type,first,count,rgb,lit=0){
    if(!count)return
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
    gl.vertexAttribPointer(point,3,gl.FLOAT,false,0,0)
    gl.uniform3fv(color,rgb)
    gl.uniform1i(shaded,lit)
    gl.drawArrays(type,first,count)
  }
  function draw(){
    frame=0
    const {clientWidth:w,clientHeight:h}=canvas
    if(!w||!h||gl.isContextLost())return
    const resolution=Math.min(window.devicePixelRatio||1,2)
    if(canvas.width!==Math.round(w*resolution))canvas.width=Math.round(w*resolution)
    if(canvas.height!==Math.round(h*resolution))canvas.height=Math.round(h*resolution)
    gl.viewport(0,0,canvas.width,canvas.height)
    gl.clearColor(0.10,0.11,0.17,1)
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    const extent=mode==='preview'?pathBounds:modelBounds
    const min=[Math.min(bed[0],extent?.low[0]??bed[0]),Math.min(bed[1],extent?.low[1]??bed[1]),Math.min(0,extent?.low[2]??0)]
    const max=[Math.max(bed[2],extent?.high[0]??bed[2]),Math.max(bed[3],extent?.high[1]??bed[3]),Math.max(0,extent?.high[2]??0)]
    const mid=min.map((a,i)=>(a+max[i])/2)
    const radius=Math.hypot(...max.map((a,i)=>a-min[i]))
    const xScale=1.68*zoom*Math.min(1,h/w)/radius
    const yScale=1.68*zoom*Math.min(1,w/h)/radius
    const rows=[
      [Math.cos(yaw)*xScale,-Math.sin(yaw)*xScale,0],
      [Math.sin(yaw)*Math.sin(pitch)*yScale,Math.cos(yaw)*Math.sin(pitch)*yScale,Math.cos(pitch)*yScale],
      [Math.sin(yaw)*Math.cos(pitch)/radius,Math.cos(yaw)*Math.cos(pitch)/radius,-Math.sin(pitch)/radius]
    ]
    const shift=rows.map((row,i)=>-row.reduce((sum,n,j)=>sum+n*mid[j],0)+(pan[i]||0))
    gl.uniformMatrix4fv(camera,false,Float32Array.from([
      rows[0][0],rows[1][0],rows[2][0],0,rows[0][1],rows[1][1],rows[2][1],0,
      rows[0][2],rows[1][2],rows[2][2],0,...shift,1
    ]))
    drawBuffer(plate,gl.TRIANGLES,0,6,[0.18,0.20,0.29])
    drawBuffer(grid,gl.LINES,0,gridCount,[0.27,0.30,0.41])
    drawBuffer(edge,gl.LINE_LOOP,0,4,[0.48,0.49,0.70])
    if(mode==='prepare'&&model){
      drawBuffer(mesh,gl.TRIANGLES,0,model.vertices.length/3,[0.66,0.58,1],1)
      drawBuffer(sample,gl.POINTS,0,(model.points?.length||0)/3,[0.72,0.65,1])
    }
    if(mode==='preview'&&toolpath){
      const current=toolpath.layers[layer]
      drawBuffer(path,gl.LINES,0,current.start,[0.55,0.42,0.84])
      drawBuffer(path,gl.LINES,current.start,current.end-current.start,[0.37,0.98,0.81])
    }
  }
  function schedule(){
    if(!frame)frame=requestAnimationFrame(draw)
  }
  const zoomBy=factor=>{
    zoom=Math.min(80,Math.max(0.35,zoom*factor))
    schedule()
  }
  const view=top=>{
    yaw=top?0:Math.PI/4
    pitch=top?Math.PI/2:0.76
    zoom=1
    pan=[0,0]
    schedule()
  }
  const listeners=new AbortController()
  const options={signal:listeners.signal}
  canvas.addEventListener('pointerdown',event=>{
    if(event.button!==0&&event.button!==2)return
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,pan:event.shiftKey||event.button===2}
    canvas.setPointerCapture(event.pointerId)
  },options)
  canvas.addEventListener('pointermove',event=>{
    if(event.pointerId!==drag?.id)return
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y
    if(drag.pan){
      pan[0]+=2*dx/canvas.clientWidth
      pan[1]-=2*dy/canvas.clientHeight
    }else{
      yaw-=dx*0.012
      pitch=Math.min(Math.PI/2,Math.max(0.06,pitch+dy*0.01))
    }
    drag.x=event.clientX
    drag.y=event.clientY
    schedule()
  },options)
  canvas.addEventListener('lostpointercapture',()=>{drag=null},options)
  canvas.addEventListener('contextmenu',event=>event.preventDefault(),options)
  canvas.addEventListener('wheel',event=>{
    event.preventDefault()
    zoomBy(Math.exp(Math.max(-100,Math.min(100,-event.deltaY))*0.004))
  },{...options,passive:false})
  const observer=new ResizeObserver(schedule)
  observer.observe(canvas)
  updateBed()
  schedule()
  return {
    setBed(next){
      const dimensions=next||[0,0,250,250]
      if(dimensions.every((value,i)=>value===bed[i]))return
      bed=dimensions
      updateBed()
      updateModel()
      schedule()
    },
    setModel(next){model=next;updateModel();schedule()},
    setToolpath(next){
      toolpath=next
      pathBounds=next?bounds(next.vertices):null
      layer=next?next.layers.length-1:0
      upload(path,next?.vertices||new Float32Array())
      schedule()
    },
    setLayer(next){layer=next;schedule()},
    setMode(next){mode=next;schedule()},
    zoomBy,view,
    dispose(){
      observer.disconnect()
      listeners.abort()
      if(frame)cancelAnimationFrame(frame)
      for(const buffer of [plate,grid,edge,mesh,sample,path])gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
    }
  }
}
