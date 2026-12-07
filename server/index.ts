import { createApp } from './app.ts';
const port=Number(process.env.PORT??3001);
const server=createApp({origin:process.env.PUBLIC_ORIGIN});
server.http.listen(port,'0.0.0.0',()=>console.log(`Comfort Zone relay listening on port ${port}`));
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,async()=>{await server.close();process.exit(0);});
