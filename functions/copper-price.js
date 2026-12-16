import {renderCopper} from "./_lib/copper-page-v529r6.js";
export async function onRequestGet(context){const response=await context.next();return renderCopper(context,response)}