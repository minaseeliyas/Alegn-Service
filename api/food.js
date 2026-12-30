import restaurants from "../lib/food-restaurants.js";
import orders from "../lib/food-orders.js";
import tables from "../lib/food-tables.js";
import {listings,requests} from "../lib/marketplace.js";
export default function handler(req,res){
 const resource=String(req.query?.resource||"restaurants");
 if(resource==="marketplace-listings")return listings(req,res);
 if(resource==="marketplace-requests")return requests(req,res);
 if(resource==="orders")return orders(req,res);
 if(resource==="tables")return tables(req,res);
 return restaurants(req,res);
}
