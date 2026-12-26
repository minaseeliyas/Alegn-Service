import restaurants from "../lib/food-restaurants.js";
import orders from "../lib/food-orders.js";
export default function handler(req,res){
 const resource=String(req.query?.resource||"restaurants");
 if(resource==="orders")return orders(req,res);
 if(resource==="tables")return (await import("../lib/food-tables.js")).default(req,res);
 return restaurants(req,res);
}
